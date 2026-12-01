-- NusaMora: tautan umum /<slug> undangan Luxe membuka venue Live Guest sebagai "tamu umum". Aditif dan idempoten.
-- Prasyarat: guest-schema.sql, admin-live.sql, security-schema.sql (rl_hit).
-- Masalah: venue hanya terbuka lewat tautan pribadi (?t=<token>), jadi /<slug> pada paket Luxe jatuh ke tampilan 2D.
-- Solusi: live_public_entry(slug) membuat satu baris tamu per perangkat (public_entry = true) dan mengembalikan tokennya;
--   browser menyimpan token itu dan membuka /live/?t=<token>. Baris tamu umum TIDAK tampil di daftar tamu pemilik
--   (RLS), tidak dihitung batas 1000 tamu, dan tidak masuk statistik tamu. Batas: 500 tamu umum per undangan,
--   120 pembuatan per jam per undangan, 5000 per jam global (rl_hit). Hanya undangan aktif, belum kedaluwarsa, experience 'live'.
-- Rollback: drop function public.live_public_entry(text, text); kembalikan policy "pemilik baca" dan guest_add/guest_stats dari guest-schema.sql;
--   alter table public.invitation_guests drop column public_entry (menghapus pula baris tamu umum).

alter table public.invitation_guests add column if not exists public_entry boolean not null default false;
create index if not exists invitation_guests_public_idx on public.invitation_guests (invitation_id) where public_entry;

-- pemilik hanya melihat tamu yang ia tambahkan sendiri
drop policy if exists "pemilik baca" on public.invitation_guests;
create policy "pemilik baca" on public.invitation_guests for select to authenticated using (not public_entry and public._owns_inv(invitation_id));

create or replace function public.guest_add(p_inv uuid, p_name text, p_phone text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(p_name, '')); ph text := nullif(regexp_replace(coalesce(p_phone, ''), '[\s\-().]', '', 'g'), ''); id uuid;
begin
  perform public._own_inv(p_inv);
  if char_length(n) < 1 or char_length(n) > 100 then raise exception 'nama_tidak_valid'; end if;
  if ph is not null and ph !~ '^\+?[0-9]{6,18}$' then raise exception 'telepon_tidak_valid'; end if;
  if (select count(*) from public.invitation_guests where invitation_id = p_inv and not public_entry) >= 1000 then raise exception 'batas_tamu_tercapai'; end if;
  perform public._rl('guest-add-' || auth.uid()::text, 300, 3600);
  insert into public.invitation_guests (invitation_id, name, phone) values (p_inv, n, ph) returning invitation_guests.id into id;
  return id;
end $$;

create or replace function public.guest_stats(p_inv uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public._own_inv(p_inv);
  return (select jsonb_build_object(
    'total', count(*), 'terkirim', count(sent_at), 'dibuka', count(opened_at),
    'rsvp', (select count(*) from public.invitation_rsvps where invitation_id = p_inv),
    'hadir', (select count(*) from public.invitation_rsvps where invitation_id = p_inv and status = 'hadir'),
    'tidak_hadir', (select count(*) from public.invitation_rsvps where invitation_id = p_inv and status = 'tidak_hadir'),
    'ragu', (select count(*) from public.invitation_rsvps where invitation_id = p_inv and status = 'ragu'),
    'pax_hadir', (select coalesce(sum(pax), 0) from public.invitation_rsvps where invitation_id = p_inv and status = 'hadir'),
    'ucapan', (select count(*) from public.guestbook_entries where invitation_id = p_inv and visible))
  from public.invitation_guests where invitation_id = p_inv and not public_entry);
end $$;

-- p_name: nama yang diketik tamu sendiri (tampil di atas kepala avatar). Kosong/tidak valid -> 'Tamu'.
drop function if exists public.live_public_entry(text);
create or replace function public.live_public_entry(p_slug text, p_name text default null) returns text language plpgsql security definer set search_path = public as $$
declare inv uuid; tk text; n text := left(btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', ' ', 'g'), '\s+', ' ', 'g')), 40);
begin
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_slug) > 60 then return null; end if;
  if n = '' then n := 'Tamu'; end if;
  select i.id into inv from public.invitations i
   where i.slug = p_slug and i.status = 'aktif' and i.experience = 'live' and (i.expires_at is null or i.expires_at > now());
  if inv is null then return null; end if;
  perform public._rl('live-public-all', 5000, 3600);
  perform public._rl('live-public-' || inv::text, 120, 3600);
  if (select count(*) from public.invitation_guests where invitation_id = inv and public_entry) >= 500 then raise exception 'ruangan_penuh'; end if;
  insert into public.invitation_guests (invitation_id, name, public_entry) values (inv, n, true) returning token into tk;
  return tk;
end $$;
revoke all on function public.live_public_entry(text, text) from public;
grant execute on function public.live_public_entry(text, text) to anon, authenticated;

-- Nama diketik tamu di layar venue (satu kali, bersama pilihan avatar); dikirim ke sini agar tampil di atas avatar bagi tamu lain.
-- Hanya tamu umum (public_entry) yang boleh mengubah namanya; nama tamu yang ditambahkan pemilik tidak bisa diganti dari venue.
create or replace function public.live_set_name(p_token text, p_name text) returns boolean language plpgsql security definer set search_path = public as $$
declare c record; n text := left(btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', ' ', 'g'), '\s+', ' ', 'g')), 40);
begin
  if n = '' then return false; end if;
  select * into c from public._guest_ctx(p_token); if c.g is null then return false; end if;
  perform public._rl('guest-setname-' || p_token, 60, 3600);
  if not exists (select 1 from public.invitation_guests where id = c.g and public_entry) then return false; end if;
  update public.invitation_guests set name = n where id = c.g;
  update public.live_presence set guest_name = n where invitation_id = c.inv and guest_id = c.g;
  return true;
end $$;
revoke all on function public.live_set_name(text, text) from public;
grant execute on function public.live_set_name(text, text) to anon, authenticated;
