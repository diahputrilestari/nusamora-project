-- =============================================================================================
-- NusaMora — Security Remediation Batch A (A1, A2, A3) — LANGKAH 1 (aman dijalankan ulang, kompatibel mundur)
-- Jalankan SETELAH essential-schema.sql (dan security-schema.sql untuk rl_hit).
--
-- A1  Rate limit RSVP & ucapan di server: penghitung di Postgres (rl_hit, aman multi-instance), kunci = hash IP
--     (salt di Edge Function) + hash perangkat + ID undangan. IP mentah tidak pernah sampai ke database.
--     Batas terpusat di public.guest_limits() (bisa ditimpa lewat security_config 'guest_rate_limits').
-- A2  Kode edit RSVP unik (CSPRNG, disimpan sebagai hash SHA-256). Nama saja tidak pernah bisa mengubah RSVP.
-- A3  Validasi URL foto di save_invitation: harus berada di bucket invitation-media milik pengguna pada host
--     Supabase proyek ini (bukan sekadar "mengandung" path), HTTPS, tanpa ../?/#/@/kredensial.
--
-- Konfigurasi: public.security_config (guest_rate_limits = timpa sebagian batas; storage_public_base = "https://<ref>.supabase.co").
-- Kompatibilitas:
--   * Semua RSVP lama tetap ada. Kolom baru edit_token_hash bernilai NULL untuk RSVP lama: tamu lama TIDAK
--     mendapat kode otomatis (tidak ada kode bawaan bersama). Mengubah RSVP lama hanya lewat pemilik undangan
--     (owner_rsvp_reset_code -> kode baru diberikan pemilik ke tamu setelah verifikasi di luar sistem).
--   * submit_rsvp / submit_wish lama TETAP ada dengan tanda tangan yang sama (klien cache lama tidak rusak),
--     tetapi diperketat: submit_rsvp tidak lagi menimpa berdasarkan nama (perbaikan F1).
--   * Langkah 2 (security-batch-a-step2.sql) mencabut akses anon ke RPC lama — jalankan SETELAH frontend baru
--     dan Edge Function guest-submit ter-deploy.
-- Rollback: lihat bagian paling bawah.
-- =============================================================================================

----------------------------------------------------------------------------- 0. Prasyarat
do $$ begin
  if to_regclass('public.rsvps') is null or to_regclass('public.wishes') is null then raise exception 'jalankan essential-schema.sql dulu'; end if;
  if to_regprocedure('public.rl_hit(text,integer,integer,text)') is null then raise exception 'jalankan security-schema.sql dulu (rl_hit)'; end if;
end $$;

----------------------------------------------------------------------------- 1. Kolom baru (aditif)
alter table public.rsvps add column if not exists edit_token_hash text;
alter table public.rsvps add column if not exists code_set_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'rsvps_edit_token_hash_fmt') then
    alter table public.rsvps add constraint rsvps_edit_token_hash_fmt check (edit_token_hash is null or edit_token_hash ~ '^[0-9a-f]{64}$');
  end if;
end $$;
create unique index if not exists rsvps_edit_token_uq on public.rsvps (edit_token_hash) where edit_token_hash is not null;
create index if not exists rsvps_inv_created_idx on public.rsvps (invitation_id, created_at desc);

-- Pemilik tetap membaca RSVP lewat RLS, tetapi hash kode edit tidak ikut terbaca dari klien.
revoke select on public.rsvps from anon, authenticated;
grant select (id, invitation_id, guest_name, attendance, pax, note, created_at, updated_at, code_set_at) on public.rsvps to authenticated;

----------------------------------------------------------------------------- 2. Konfigurasi batas terpusat
-- Tabel konfigurasi keamanan sendiri (bukan app_settings: tabel itu dijaga daftar kunci admin + validator per kunci).
-- Hanya bisa dibaca/diubah lewat fungsi SECURITY DEFINER / role postgres; RLS aktif tanpa policy = tertutup untuk klien.
create table if not exists public.security_config (
  key text primary key check (key in ('guest_rate_limits', 'storage_public_base')),
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.security_config enable row level security;
revoke all on public.security_config from public, anon, authenticated;

create or replace function public.guest_limits() returns jsonb
language sql stable security definer set search_path = public as $$
  -- [batas, jendela_detik]. "inv_*" = beban per undangan dihitung dari tabel (tanpa blokir bertingkat, anti-DoS).
  select jsonb_build_object(
    'rsvp_ip_inv',     jsonb_build_array(40, 600),    -- satu IP (mis. wifi gedung) ke satu undangan
    'rsvp_dev_inv',    jsonb_build_array(8, 600),     -- satu perangkat ke satu undangan
    'rsvp_ip',         jsonb_build_array(60, 3600),   -- satu IP ke semua undangan
    'rsvp_inv',        jsonb_build_array(300, 600),   -- RSVP baru per undangan per 10 menit -> "sibuk, coba lagi"
    'code_bad_ip',     jsonb_build_array(10, 3600),   -- kode edit salah per IP
    'lookup_ip',       jsonb_build_array(20, 600),    -- pencarian RSVP dengan kode per IP
    'wish_ip_inv',     jsonb_build_array(20, 600),
    'wish_dev_inv',    jsonb_build_array(4, 600),
    'wish_ip',         jsonb_build_array(40, 3600),
    'wish_inv_hold',   jsonb_build_array(60, 600),    -- di atas ini ucapan baru disimpan tersembunyi (moderasi), bukan ditolak
    'max_rows',        3000
  ) || coalesce((select c.value from public.security_config c where c.key = 'guest_rate_limits' and jsonb_typeof(c.value) = 'object'), '{}'::jsonb)
$$;
revoke execute on function public.guest_limits() from public, anon, authenticated;

-- Satu titik pemeriksaan: kembalikan detik tunggu bila diblokir, null bila boleh.
create or replace function public._guest_rl(p_name text, p_subject text) returns int
language plpgsql volatile security definer set search_path = public as $$
declare cfg jsonb := public.guest_limits() -> p_name; r jsonb;
begin
  if cfg is null or jsonb_typeof(cfg) <> 'array' or p_subject is null then return null; end if;
  r := public.rl_hit('guest:' || p_name || ':' || p_subject, (cfg->>0)::int, (cfg->>1)::int, 'guest_rate_limited:' || p_name);
  if coalesce((r->>'allowed')::boolean, true) then return null; end if;
  return greatest(1, coalesce((r->>'retry_after')::int, (cfg->>1)::int));
end $$;
revoke execute on function public._guest_rl(text,text) from public, anon, authenticated;

----------------------------------------------------------------------------- 3. Kode edit RSVP
-- 20 karakter dari alfabet 32 simbol (tanpa 0/1/I/O) = 100 bit acak dari gen_random_uuid() (CSPRNG Postgres).
-- Byte 6 dan 8 UUID v4 (bit versi/varian) dilewati agar setiap simbol seragam.
create or replace function public._rsvp_new_code() returns text
language plpgsql volatile security definer set search_path = public as $$
declare a constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; b bytea; s text := ''; i int;
begin
  b := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
  for i in 0..31 loop
    continue when i % 16 in (6, 8);
    s := s || substr(a, (get_byte(b, i) % 32) + 1, 1);
    exit when length(s) = 20;
  end loop;
  return substr(s, 1, 4) || '-' || substr(s, 5, 4) || '-' || substr(s, 9, 4) || '-' || substr(s, 13, 4) || '-' || substr(s, 17, 4);
end $$;
revoke execute on function public._rsvp_new_code() from public, anon, authenticated;

-- Normalisasi input tamu (huruf kecil, spasi, tanda hubung, O->0 tidak dipakai di alfabet) lalu hash.
create or replace function public._rsvp_code_hash(p_code text) returns text
language plpgsql immutable security definer set search_path = public as $$
declare c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if c !~ '^[2-9A-HJ-NP-Z]{20}$' then return null; end if;
  return encode(sha256(convert_to('nusamora-rsvp-v1:' || c, 'UTF8')), 'hex');
end $$;
revoke execute on function public._rsvp_code_hash(text) from public, anon, authenticated;

create or replace function public._rsvp_view(r public.rsvps) returns jsonb language sql immutable as $$
  select jsonb_build_object('name', r.guest_name, 'attendance', r.attendance, 'pax', r.pax, 'note', r.note, 'updated_at', r.updated_at)
$$;
revoke execute on function public._rsvp_view(public.rsvps) from public, anon, authenticated;

create or replace function public._refresh_guest_count(p_inv uuid) returns void
language sql volatile security definer set search_path = public as $$
  update public.invitations set guest_count = (select coalesce(sum(pax), 0) from public.rsvps where invitation_id = p_inv and attendance = 'hadir') where id = p_inv
$$;
revoke execute on function public._refresh_guest_count(uuid) from public, anon, authenticated;

----------------------------------------------------------------------------- 4. RPC tamu baru (HANYA service_role, dipanggil Edge Function guest-submit)
-- p_ip / p_dev: hash hex 64 karakter (SHA-256 + RATE_LIMIT_SALT di Edge). Tidak pernah IP/ID mentah.
create or replace function public.guest_rsvp_submit(p_slug text, p_ip text, p_dev text, p_name text, p_attendance text, p_pax int, p_note text, p_code text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare i public.invitations; nm text; nt text; px int; w int; r public.rsvps; h text; code text; lim jsonb := public.guest_limits(); iid text;
begin
  if coalesce(p_ip, '') !~ '^[0-9a-f]{64}$' or coalesce(p_dev, '') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'error', 'permintaan_tidak_valid'); end if;
  -- validasi panjang: tolak, jangan potong diam-diam
  if char_length(coalesce(p_name, '')) > 60 or char_length(coalesce(p_note, '')) > 300 then return jsonb_build_object('ok', false, 'error', 'terlalu_panjang'); end if;
  i := public._public_inv(p_slug);
  if i.id is null then return jsonb_build_object('ok', false, 'error', 'tidak_tersedia'); end if;
  if coalesce((i.content #>> '{features,rsvp}')::boolean, true) is not true then return jsonb_build_object('ok', false, 'error', 'fitur_nonaktif'); end if;
  iid := i.id::text;
  w := coalesce(public._guest_rl('rsvp_ip', p_ip), public._guest_rl('rsvp_ip_inv', p_ip || ':' || iid), public._guest_rl('rsvp_dev_inv', p_dev || ':' || iid));
  if w is not null then return jsonb_build_object('ok', false, 'error', 'terlalu_banyak_permintaan', 'retry_after', w); end if;

  nm := public._clean(p_name, 60); nt := public._clean(p_note, 300);
  if nm is null then return jsonb_build_object('ok', false, 'error', 'nama_wajib'); end if;
  if p_attendance is null or p_attendance not in ('hadir','tidak','ragu') then return jsonb_build_object('ok', false, 'error', 'kehadiran_tidak_valid'); end if;
  px := case when p_attendance = 'tidak' then 0 else greatest(1, least(coalesce(p_pax, 1), 10)) end;

  if nullif(trim(coalesce(p_code, '')), '') is not null then
    -- ===== ubah dengan kode
    h := public._rsvp_code_hash(p_code);
    if h is not null then select * into r from public.rsvps where edit_token_hash = h and invitation_id = i.id for update; end if;
    if r.id is null then
      w := public._guest_rl('code_bad_ip', p_ip);
      if w is not null then return jsonb_build_object('ok', false, 'error', 'terlalu_banyak_permintaan', 'retry_after', w); end if;
      return jsonb_build_object('ok', false, 'error', 'kode_tidak_valid');
    end if;
    if lower(nm) <> lower(r.guest_name) and exists (select 1 from public.rsvps where invitation_id = i.id and lower(guest_name) = lower(nm) and id <> r.id) then
      return jsonb_build_object('ok', false, 'error', 'nama_sudah_dipakai');
    end if;
    update public.rsvps set guest_name = nm, attendance = p_attendance, pax = px, note = nt, updated_at = now() where id = r.id returning * into r;
    perform public._refresh_guest_count(i.id);
    return jsonb_build_object('ok', true, 'updated', true, 'rsvp', public._rsvp_view(r));
  end if;

  -- ===== RSVP pertama: nama yang sudah ada TIDAK ditimpa (F1)
  if exists (select 1 from public.rsvps where invitation_id = i.id and lower(guest_name) = lower(nm)) then
    return jsonb_build_object('ok', false, 'error', 'nama_sudah_dipakai');
  end if;
  if (select count(*) from public.rsvps where invitation_id = i.id and created_at > now() - make_interval(secs => (lim #>> '{rsvp_inv,1}')::int)) >= (lim #>> '{rsvp_inv,0}')::int then
    return jsonb_build_object('ok', false, 'error', 'sedang_sibuk', 'retry_after', 60);
  end if;
  if (select count(*) from public.rsvps where invitation_id = i.id) >= (lim->>'max_rows')::int then return jsonb_build_object('ok', false, 'error', 'batas_tercapai'); end if;
  code := public._rsvp_new_code();
  begin
    insert into public.rsvps (invitation_id, guest_name, attendance, pax, note, edit_token_hash, code_set_at)
    values (i.id, nm, p_attendance, px, nt, public._rsvp_code_hash(code), now()) returning * into r;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'nama_sudah_dipakai');   -- balapan dua kiriman nama sama
  end;
  perform public._refresh_guest_count(i.id);
  -- kode hanya dikembalikan SEKALI, di respons ini; database hanya menyimpan hash.
  return jsonb_build_object('ok', true, 'created', true, 'code', code, 'rsvp', public._rsvp_view(r));
end $$;

create or replace function public.guest_rsvp_lookup(p_slug text, p_ip text, p_code text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare i public.invitations; r public.rsvps; h text; w int;
begin
  if coalesce(p_ip, '') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'error', 'permintaan_tidak_valid'); end if;
  w := public._guest_rl('lookup_ip', p_ip);
  if w is not null then return jsonb_build_object('ok', false, 'error', 'terlalu_banyak_permintaan', 'retry_after', w); end if;
  i := public._public_inv(p_slug);
  if i.id is null then return jsonb_build_object('ok', false, 'error', 'tidak_tersedia'); end if;
  h := public._rsvp_code_hash(p_code);
  if h is not null then select * into r from public.rsvps where edit_token_hash = h and invitation_id = i.id; end if;
  if r.id is null then
    w := public._guest_rl('code_bad_ip', p_ip);
    if w is not null then return jsonb_build_object('ok', false, 'error', 'terlalu_banyak_permintaan', 'retry_after', w); end if;
    return jsonb_build_object('ok', false, 'error', 'kode_tidak_valid');
  end if;
  return jsonb_build_object('ok', true, 'rsvp', public._rsvp_view(r));
end $$;

create or replace function public.guest_wish_submit(p_slug text, p_ip text, p_dev text, p_name text, p_message text, p_attendance text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare i public.invitations; nm text; msg text; w int; x public.wishes; lim jsonb := public.guest_limits(); iid text; hold boolean;
begin
  if coalesce(p_ip, '') !~ '^[0-9a-f]{64}$' or coalesce(p_dev, '') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'error', 'permintaan_tidak_valid'); end if;
  if char_length(coalesce(p_name, '')) > 60 or char_length(coalesce(p_message, '')) > 500 then return jsonb_build_object('ok', false, 'error', 'terlalu_panjang'); end if;
  i := public._public_inv(p_slug);
  if i.id is null then return jsonb_build_object('ok', false, 'error', 'tidak_tersedia'); end if;
  if coalesce((i.content #>> '{features,guestbook}')::boolean, true) is not true then return jsonb_build_object('ok', false, 'error', 'fitur_nonaktif'); end if;
  iid := i.id::text;
  w := coalesce(public._guest_rl('wish_ip', p_ip), public._guest_rl('wish_ip_inv', p_ip || ':' || iid), public._guest_rl('wish_dev_inv', p_dev || ':' || iid));
  if w is not null then return jsonb_build_object('ok', false, 'error', 'terlalu_banyak_permintaan', 'retry_after', w); end if;
  nm := public._clean(p_name, 60); msg := public._clean(p_message, 500);
  if nm is null or msg is null then return jsonb_build_object('ok', false, 'error', 'isi_wajib'); end if;
  if exists (select 1 from public.wishes where invitation_id = i.id and lower(guest_name) = lower(nm) and message = msg) then
    return jsonb_build_object('ok', false, 'error', 'duplikat');
  end if;
  if (select count(*) from public.wishes where invitation_id = i.id) >= (lim->>'max_rows')::int then return jsonb_build_object('ok', false, 'error', 'batas_tercapai'); end if;
  -- banjir per undangan: simpan tersembunyi untuk moderasi pemilik (tamu sah tidak ditolak, tampilan publik tidak dibanjiri)
  hold := (select count(*) from public.wishes where invitation_id = i.id and created_at > now() - make_interval(secs => (lim #>> '{wish_inv_hold,1}')::int)) >= (lim #>> '{wish_inv_hold,0}')::int;
  insert into public.wishes (invitation_id, guest_name, message, attendance, hidden)
  values (i.id, nm, msg, case when p_attendance in ('hadir','tidak','ragu') then p_attendance end, hold) returning * into x;
  update public.invitations set wish_count = (select count(*) from public.wishes where invitation_id = i.id and not hidden) where id = i.id;
  return jsonb_build_object('ok', true, 'held', hold, 'wish', jsonb_build_object('id', x.id, 'name', x.guest_name, 'message', x.message, 'attendance', x.attendance, 'created_at', x.created_at));
end $$;

revoke execute on function public.guest_rsvp_submit(text,text,text,text,text,int,text,text), public.guest_rsvp_lookup(text,text,text),
  public.guest_wish_submit(text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.guest_rsvp_submit(text,text,text,text,text,int,text,text), public.guest_rsvp_lookup(text,text,text),
  public.guest_wish_submit(text,text,text,text,text,text) to service_role;

----------------------------------------------------------------------------- 5. RPC pemilik (dashboard)
create or replace function public._own_rsvp(p_id uuid) returns public.rsvps
language plpgsql stable security definer set search_path = public as $$
declare r public.rsvps;
begin
  if auth.uid() is null then raise exception 'tidak_diizinkan' using errcode = '28000'; end if;
  select x.* into r from public.rsvps x join public.invitations i on i.id = x.invitation_id where x.id = p_id and i.user_id = auth.uid();
  if r.id is null then raise exception 'tidak_ditemukan'; end if;
  return r;
end $$;
revoke execute on function public._own_rsvp(uuid) from public, anon, authenticated;

-- Membuat kode baru (kode lama langsung tidak berlaku). Pemilik menyerahkannya ke tamu setelah memastikan identitasnya.
create or replace function public.owner_rsvp_reset_code(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare r public.rsvps := public._own_rsvp(p_id); code text := public._rsvp_new_code();
begin
  update public.rsvps set edit_token_hash = public._rsvp_code_hash(code), code_set_at = now() where id = r.id;
  return jsonb_build_object('ok', true, 'code', code);
end $$;

-- Mencabut kode tanpa membuat yang baru (mis. kode bocor).
create or replace function public.owner_rsvp_revoke_code(p_id uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare r public.rsvps := public._own_rsvp(p_id);
begin update public.rsvps set edit_token_hash = null, code_set_at = null where id = r.id; return true; end $$;

create or replace function public.owner_rsvp_delete(p_id uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare r public.rsvps := public._own_rsvp(p_id);
begin delete from public.rsvps where id = r.id; perform public._refresh_guest_count(r.invitation_id); return true; end $$;

revoke execute on function public.owner_rsvp_reset_code(uuid), public.owner_rsvp_revoke_code(uuid), public.owner_rsvp_delete(uuid) from public, anon;
grant execute on function public.owner_rsvp_reset_code(uuid), public.owner_rsvp_revoke_code(uuid), public.owner_rsvp_delete(uuid) to authenticated;

----------------------------------------------------------------------------- 6. RPC lama diperketat (tanda tangan sama; dicabut dari anon di langkah 2)
create or replace function public.submit_rsvp(p_slug text, p_name text, p_attendance text, p_pax int, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare i public.invitations; nm text := public._clean(p_name, 60); nt text := public._clean(p_note, 300); px int; lim jsonb := public.guest_limits(); code text;
begin
  if char_length(coalesce(p_name, '')) > 60 or char_length(coalesce(p_note, '')) > 300 then return jsonb_build_object('ok', false, 'error', 'terlalu_panjang'); end if;
  i := public._public_inv(p_slug);
  if i.id is null then return jsonb_build_object('ok', false, 'error', 'tidak_tersedia'); end if;
  if coalesce((i.content #>> '{features,rsvp}')::boolean, true) is not true then return jsonb_build_object('ok', false, 'error', 'fitur_nonaktif'); end if;
  if nm is null then return jsonb_build_object('ok', false, 'error', 'nama_wajib'); end if;
  if p_attendance is null or p_attendance not in ('hadir','tidak','ragu') then return jsonb_build_object('ok', false, 'error', 'kehadiran_tidak_valid'); end if;
  px := case when p_attendance = 'tidak' then 0 else greatest(1, least(coalesce(p_pax, 1), 10)) end;
  -- F1: tidak ada lagi upsert berdasarkan nama.
  if exists (select 1 from public.rsvps where invitation_id = i.id and lower(guest_name) = lower(nm)) then return jsonb_build_object('ok', false, 'error', 'nama_sudah_dipakai'); end if;
  if (select count(*) from public.rsvps where invitation_id = i.id and created_at > now() - make_interval(secs => (lim #>> '{rsvp_inv,1}')::int)) >= (lim #>> '{rsvp_inv,0}')::int then
    return jsonb_build_object('ok', false, 'error', 'sedang_sibuk');
  end if;
  if (select count(*) from public.rsvps where invitation_id = i.id) >= (lim->>'max_rows')::int then return jsonb_build_object('ok', false, 'error', 'batas_tercapai'); end if;
  code := public._rsvp_new_code();
  begin
    insert into public.rsvps (invitation_id, guest_name, attendance, pax, note, edit_token_hash, code_set_at) values (i.id, nm, p_attendance, px, nt, public._rsvp_code_hash(code), now());
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'nama_sudah_dipakai'); end;
  perform public._refresh_guest_count(i.id);
  return jsonb_build_object('ok', true, 'attendance', p_attendance, 'pax', px, 'code', code);
end $$;

create or replace function public.submit_wish(p_slug text, p_name text, p_message text, p_attendance text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare i public.invitations; nm text := public._clean(p_name, 60); msg text := public._clean(p_message, 500); w public.wishes; lim jsonb := public.guest_limits(); hold boolean;
begin
  if char_length(coalesce(p_name, '')) > 60 or char_length(coalesce(p_message, '')) > 500 then return jsonb_build_object('ok', false, 'error', 'terlalu_panjang'); end if;
  i := public._public_inv(p_slug);
  if i.id is null then return jsonb_build_object('ok', false, 'error', 'tidak_tersedia'); end if;
  if coalesce((i.content #>> '{features,guestbook}')::boolean, true) is not true then return jsonb_build_object('ok', false, 'error', 'fitur_nonaktif'); end if;
  if nm is null or msg is null then return jsonb_build_object('ok', false, 'error', 'isi_wajib'); end if;
  if exists (select 1 from public.wishes where invitation_id = i.id and lower(guest_name) = lower(nm) and message = msg) then return jsonb_build_object('ok', false, 'error', 'duplikat'); end if;
  if (select count(*) from public.wishes where invitation_id = i.id and lower(guest_name) = lower(nm) and created_at > now() - interval '1 minute') >= 2 then
    return jsonb_build_object('ok', false, 'error', 'terlalu_cepat');
  end if;
  if (select count(*) from public.wishes where invitation_id = i.id) >= (lim->>'max_rows')::int then return jsonb_build_object('ok', false, 'error', 'batas_tercapai'); end if;
  hold := (select count(*) from public.wishes where invitation_id = i.id and created_at > now() - make_interval(secs => (lim #>> '{wish_inv_hold,1}')::int)) >= (lim #>> '{wish_inv_hold,0}')::int;
  insert into public.wishes (invitation_id, guest_name, message, attendance, hidden)
  values (i.id, nm, msg, case when p_attendance in ('hadir','tidak','ragu') then p_attendance end, hold) returning * into w;
  update public.invitations set wish_count = (select count(*) from public.wishes where invitation_id = i.id and not hidden) where id = i.id;
  return jsonb_build_object('ok', true, 'held', hold, 'wish', jsonb_build_object('id', w.id, 'name', w.guest_name, 'message', w.message, 'attendance', w.attendance, 'created_at', w.created_at));
end $$;

----------------------------------------------------------------------------- 7. A3: validasi URL foto
-- Basis URL storage proyek disimpan di security_config 'storage_public_base' (mis. https://<ref>.supabase.co).
-- Bila belum diisi, hanya pemeriksaan bentuk yang dipakai (host apa pun ditolak bila ada kredensial/port/../?/#).
create or replace function public.media_url_ok(p_url text, p_uid uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare u text := coalesce(p_url, ''); base text; path text := '/storage/v1/object/public/invitation-media/' || p_uid::text || '/';
begin
  if p_uid is null or u = '' or char_length(u) > 600 then return false; end if;
  if u !~* '^https://[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/' then return false; end if;           -- HTTPS, host DNS (bukan IP literal, bukan port, bukan user@)
  if u ~ '[?#\\\s]' or u ~* '%(2e|2f|5c|00)' or position('/../' in u) > 0 or position('/./' in u) > 0 then return false; end if;
  if u !~ ('^https://[^/]+' || replace(path, '.', '\.') || '[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*$') then return false; end if;   -- path harus diawali prefix bucket milik pengguna
  select nullif(rtrim(trim(both '"' from s.value::text), '/'), '') into base from public.security_config s where s.key = 'storage_public_base';
  if base is not null and lower(u) not like lower(base) || '/storage/v1/object/public/invitation-media/%' then return false; end if;
  return true;
end $$;
revoke execute on function public.media_url_ok(text,uuid) from public, anon;
grant execute on function public.media_url_ok(text,uuid) to authenticated;

-- Patch save_invitation (versi aktif = essential-schema.sql) TANPA menyalin seluruh fungsi:
-- ganti setiap "u not like pref" menjadi "not public.media_url_ok(u, uid)". Idempoten; gagal keras bila pola tidak ditemukan.
do $$
declare src text; def text; n int;
begin
  select pg_get_functiondef('public.save_invitation(uuid,text,date,jsonb)'::regprocedure) into def;
  if position('media_url_ok' in def) > 0 then raise notice 'save_invitation sudah memakai media_url_ok'; return; end if;
  n := (char_length(def) - char_length(replace(def, 'u not like pref', ''))) / char_length('u not like pref');
  if n < 1 then raise exception 'pola validasi foto save_invitation tidak ditemukan; tinjau manual'; end if;
  src := replace(def, 'u not like pref', 'not public.media_url_ok(u, uid)');
  execute src;
  raise notice 'save_invitation: % pemeriksaan foto diganti media_url_ok', n;
end $$;

-- Laporan (bukan perubahan): foto tersimpan yang tidak lolos aturan baru. Tidak ada data yang diubah.
create or replace function public.admin_media_url_report() returns table(invitation_id uuid, user_id uuid, field text, url text)
language sql stable security definer set search_path = public as $$
  with x as (
    select i.id, i.user_id, k as field, i.content #>> array['photos', k] as url from public.invitations i, unnest(array['cover','bride','groom']) k
    union all
    select i.id, i.user_id, 'photos.gallery', g #>> '{}' from public.invitations i, jsonb_array_elements(case when jsonb_typeof(i.content #> '{photos,gallery}') = 'array' then i.content #> '{photos,gallery}' else '[]' end) g
    union all
    select i.id, i.user_id, 'story.photo', s ->> 'photo' from public.invitations i, jsonb_array_elements(case when jsonb_typeof(i.content -> 'story') = 'array' then i.content -> 'story' else '[]' end) s
  )
  select id, user_id, field, left(url, 300) from x where coalesce(url, '') <> '' and not public.media_url_ok(url, user_id)
$$;
revoke execute on function public.admin_media_url_report() from public, anon, authenticated;

----------------------------------------------------------------------------- 8. A4: batas ukuran log keamanan
-- Detail > 2 KB diganti ringkasan (tanpa isi) agar satu kejadian tidak bisa memenuhi tabel. Retensi 90 hari tetap
-- dijalankan rl_hit (pembersihan oportunistik) dan sekarang juga lewat security_events_purge() yang bisa dijadwalkan.
create or replace function public.log_security_event(p_kind text, p_actor text, p_detail jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare d jsonb := coalesce(p_detail, '{}'::jsonb); n int := octet_length(coalesce(p_detail, '{}'::jsonb)::text);
begin
  if n > 2048 then d := jsonb_build_object('truncated', true, 'bytes', n); end if;
  insert into public.security_events(kind, actor, detail) values (left(coalesce(p_kind, 'unknown'), 60), left(p_actor, 80), d);
end $$;
revoke all on function public.log_security_event(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.log_security_event(text, text, jsonb) to service_role;

create or replace function public.security_events_purge(p_days int default 90) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.security_events where at < now() - make_interval(days => greatest(30, least(365, coalesce(p_days, 90))));
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.security_events_purge(int) from public, anon, authenticated;
grant execute on function public.security_events_purge(int) to service_role;

-- =============================================================================================
-- ROLLBACK (manual; data RSVP/ucapan tidak hilang):
--   1. Jalankan ulang backend/essential-schema.sql (mengembalikan submit_rsvp/submit_wish/save_invitation lama).
--   2. drop function if exists public.guest_rsvp_submit(text,text,text,text,text,int,text,text), public.guest_rsvp_lookup(text,text,text),
--        public.guest_wish_submit(text,text,text,text,text,text), public.owner_rsvp_reset_code(uuid), public.owner_rsvp_revoke_code(uuid),
--        public.owner_rsvp_delete(uuid), public._own_rsvp(uuid), public.admin_media_url_report(), public.media_url_ok(text,uuid),
--        public._guest_rl(text,text), public.guest_limits(), public._rsvp_new_code(), public._rsvp_code_hash(text), public._rsvp_view(public.rsvps),
--        public._refresh_guest_count(uuid), public.security_events_purge(int);
--      (log_security_event: jalankan ulang backend/security-schema.sql untuk versi tanpa batas ukuran)
--   3. grant select on public.rsvps to authenticated;   drop table if exists public.security_config;   (kolom edit_token_hash/code_set_at boleh dibiarkan; aditif)
-- =============================================================================================
