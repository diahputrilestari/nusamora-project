-- NusaMora: Account & Security Center, preferensi notifikasi pelanggan. ADITIF dan idempoten (aman diterapkan berulang).
-- Prasyarat: supabase-schema.sql (profiles), admin-notifications.sql (notif_outbox).
--
-- Prinsip:
--  * Hanya menambah tabel + satu pemicu. TIDAK mengubah notif_emit / notif_announce / aturan notifikasi yang ada.
--  * Pelanggan hanya bisa membaca dan mengubah baris miliknya (RLS: auth.uid() = user_id).
--  * Yang dapat dimatikan hanya notifikasi NON-transaksional: pengumuman dan pengingat langganan, per kanal (email, WhatsApp).
--    Notifikasi transaksional (pembayaran, undangan aktif, balasan tiket, selamat datang) tetap terkirim.
--  * Tidak ada password/kredensial di tabel ini. Perubahan password dan email sepenuhnya lewat Supabase Auth.
--  * Pesan yang dimatikan pelanggan tidak dihapus: baris outbox dibuat berstatus 'skipped' dengan alasan, sehingga admin tetap melihat jejaknya.

create table if not exists public.notif_preferences (
  user_id           uuid primary key references auth.users(id) on delete cascade,
  email_pengumuman  boolean not null default true,
  wa_pengumuman     boolean not null default true,
  email_pengingat   boolean not null default true,
  wa_pengingat      boolean not null default true,
  updated_at        timestamptz not null default now()
);
alter table public.notif_preferences enable row level security;

drop policy if exists "preferensi notifikasi sendiri: baca" on public.notif_preferences;
create policy "preferensi notifikasi sendiri: baca" on public.notif_preferences for select to authenticated using (auth.uid() = user_id);
drop policy if exists "preferensi notifikasi sendiri: tambah" on public.notif_preferences;
create policy "preferensi notifikasi sendiri: tambah" on public.notif_preferences for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "preferensi notifikasi sendiri: ubah" on public.notif_preferences;
create policy "preferensi notifikasi sendiri: ubah" on public.notif_preferences for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.notif_preferences from public, anon, authenticated;
grant select, insert, update on public.notif_preferences to authenticated;

create or replace function public.notif_prefs_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists notif_prefs_touch_trg on public.notif_preferences;
create trigger notif_prefs_touch_trg before update on public.notif_preferences for each row execute function public.notif_prefs_touch();

-- Pemicu pada antrean: bila penerima (pelanggan) mematikan kategori+kanal ini, pesan dicatat 'skipped' dan tidak akan dikirim.
-- Hanya menyentuh baris untuk pelanggan (recipient_kind = 'customer') yang berstatus 'pending', dan hanya event non-transaksional.
create or replace function public.notif_outbox_respect_prefs() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_off boolean;
begin
  if new.recipient_kind is distinct from 'customer' or new.user_id is null or new.status is distinct from 'pending' then return new; end if;
  if new.event not in ('announcement', 'subscription_expiring') then return new; end if;
  select case
           when new.event = 'announcement' and new.channel = 'email' then not p.email_pengumuman
           when new.event = 'announcement' and new.channel = 'whatsapp' then not p.wa_pengumuman
           when new.event = 'subscription_expiring' and new.channel = 'email' then not p.email_pengingat
           when new.event = 'subscription_expiring' and new.channel = 'whatsapp' then not p.wa_pengingat
           else false end
    into v_off from public.notif_preferences p where p.user_id = new.user_id;
  if coalesce(v_off, false) then
    new.status := 'skipped';
    new.last_error := 'Dinonaktifkan oleh pelanggan di preferensi notifikasi';
  end if;
  return new;
exception when others then
  raise warning 'notif_outbox_respect_prefs: %', sqlerrm; return new;   -- tidak boleh menggagalkan pembuatan pesan
end $$;
revoke all on function public.notif_outbox_respect_prefs() from public, anon, authenticated;

drop trigger if exists notif_outbox_prefs_trg on public.notif_outbox;
create trigger notif_outbox_prefs_trg before insert on public.notif_outbox for each row execute function public.notif_outbox_respect_prefs();
