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

-- ============================================================================================================
-- Foto profil. Bucket PRIVAT 'avatars' (tampil lewat signed URL berumur pendek), satu folder per pengguna: avatars/<user_id>/<berkas>.
--  * Hanya pemilik yang bisa membaca/mengunggah/mengubah/menghapus berkasnya (RLS storage.objects berdasarkan folder = auth.uid()).
--  * Tipe dibatasi png/jpeg/webp, maksimal 1 MB (browser mengecilkan ke 512x512 JPEG dan membuang metadata EXIF sebelum unggah).
--  * profiles.avatar_path hanya boleh menunjuk ke folder milik pengguna itu sendiri (CHECK), jadi tidak bisa diarahkan ke berkas orang lain.
-- ============================================================================================================
alter table public.profiles add column if not exists avatar_path text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_avatar_path_own_folder' and conrelid = 'public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_avatar_path_own_folder
      check (avatar_path is null or (avatar_path like id::text || '/%' and char_length(avatar_path) <= 200 and avatar_path !~ '\.\.'));
  end if;
end $$;

-- Pengerasan keamanan membatasi UPDATE pelanggan pada profiles ke kolom tertentu (full_name, whatsapp). Tanpa hak kolom ini,
-- menyimpan avatar_path ditolak (42501). Hanya kolom ini yang ditambahkan; kolom lain (status, plan, dst.) tetap tidak bisa diubah pelanggan.
grant update (avatar_path) on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/png','image/jpeg','image/webp'];

drop policy if exists "avatars baca sendiri" on storage.objects;
create policy "avatars baca sendiri" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists "avatars unggah sendiri" on storage.objects;
create policy "avatars unggah sendiri" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text and split_part(name, '/', 3) = '');
drop policy if exists "avatars ubah sendiri" on storage.objects;
create policy "avatars ubah sendiri" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text) with check (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists "avatars hapus sendiri" on storage.objects;
create policy "avatars hapus sendiri" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
