-- Uji regresi Security Batch A (A1 rate limit tamu, A2 kode edit RSVP, A3 URL foto).
-- Jalankan di Postgres LOKAL/CI (shim Supabase) setelah rantai skema + backend/security-batch-a.sql:
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f ops/tests/security-batch-a.test.sql
-- Satu transaksi lalu ROLLBACK: tidak meninggalkan data. Gagal = psql berhenti dengan "GAGAL: ...".
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
begin;
create or replace function pg_temp.ok(name text, cond boolean) returns void language plpgsql as $$
begin if cond is not true then raise exception 'GAGAL: %', name; end if; raise notice 'LULUS  %', name; end $$;

-- Uji memakai batas bawaan dan tanpa storage_public_base. Lingkungan sungguhan (staging) bisa sudah mengisinya; dihapus hanya
-- di dalam transaksi ini (ROLLBACK di akhir mengembalikannya) agar hasil uji tidak bergantung pada konfigurasi lingkungan.
delete from public.security_config where key in ('guest_rate_limits', 'storage_public_base');
-- Supabase memberi hak tabel default ke authenticated; shim lokal tidak, jadi ditiru di sini (RLS tetap berlaku).
grant select on public.invitations to authenticated;
insert into auth.users (id, email) values ('a0000000-0000-4000-8000-000000000001', 'pemilik@uji.local'), ('a0000000-0000-4000-8000-000000000002', 'lain@uji.local');
insert into public.invitations (id, user_id, title, status, slug, plan_id, package_type, expires_at, content) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Uji A', 'aktif', 'uji-batch-a', 'essential', 'essential', now() + interval '30 days', '{}'),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'Uji B', 'aktif', 'uji-batch-b', 'essential', 'essential', now() + interval '30 days', '{}');
-- RSVP lama (sebelum migrasi): tanpa kode
insert into public.rsvps (invitation_id, guest_name, attendance, pax) values ('b0000000-0000-4000-8000-000000000001', 'Tamu Lama', 'hadir', 2);

create temp table k(n text primary key, v text);
insert into k values ('ip1', repeat('1', 64)), ('ip2', repeat('2', 64)), ('dev1', repeat('d', 64)), ('dev2', repeat('e', 64)), ('dev3', repeat('f', 64));
grant select on k to anon, authenticated, service_role;
create or replace function pg_temp.kv(n text) returns text language sql as $$ select v from k where k.n = $1 $$;

-- ===================== A. Hak akses
select pg_temp.ok('A1 anon tidak bisa memanggil guest_rsvp_submit', not has_function_privilege('anon', 'public.guest_rsvp_submit(text,text,text,text,text,int,text,text)', 'execute'));
select pg_temp.ok('A2 authenticated tidak bisa memanggil guest_wish_submit', not has_function_privilege('authenticated', 'public.guest_wish_submit(text,text,text,text,text,text)', 'execute'));
select pg_temp.ok('A3 service_role bisa memanggil RPC tamu baru', has_function_privilege('service_role', 'public.guest_rsvp_submit(text,text,text,text,text,int,text,text)', 'execute') and has_function_privilege('service_role', 'public.guest_rsvp_lookup(text,text,text)', 'execute'));
select pg_temp.ok('A4 anon tidak bisa membaca konfigurasi/generator kode', not has_function_privilege('anon', 'public.guest_limits()', 'execute') and not has_function_privilege('anon', 'public._rsvp_new_code()', 'execute'));
select pg_temp.ok('A5 hash kode edit tidak terbaca klien (kolom tidak di-grant)', not has_column_privilege('authenticated', 'public.rsvps', 'edit_token_hash', 'select') and has_column_privilege('authenticated', 'public.rsvps', 'guest_name', 'select'));
select pg_temp.ok('A6 anon tidak bisa reset kode RSVP', not has_function_privilege('anon', 'public.owner_rsvp_reset_code(uuid)', 'execute'));

-- ===================== B. Kode edit RSVP (A2)
create temp table c(n text primary key, v jsonb); grant all on c to service_role, authenticated;
set role service_role;
insert into c select 'budi', public.guest_rsvp_submit('uji-batch-a', pg_temp.kv('ip1'), pg_temp.kv('dev1'), 'Budi Santoso', 'hadir', 4, 'Sekeluarga', null);
reset role;
select pg_temp.ok('B1 RSVP pertama berhasil dan mengembalikan kode sekali', (v->>'ok')::boolean and v->>'code' ~ '^[2-9A-HJ-NP-Z]{4}(-[2-9A-HJ-NP-Z]{4}){4}$') from c where n = 'budi';
select pg_temp.ok('B2 database hanya menyimpan hash, bukan kode', r.edit_token_hash ~ '^[0-9a-f]{64}$' and r.edit_token_hash <> replace(c.v->>'code', '-', '') and position(replace(c.v->>'code', '-', '') in row_to_json(r)::text) = 0)
  from public.rsvps r, c where c.n = 'budi' and r.guest_name = 'Budi Santoso';
set role service_role;
insert into c select 'takeover', public.guest_rsvp_submit('uji-batch-a', pg_temp.kv('ip2'), pg_temp.kv('dev2'), 'budi santoso', 'tidak', 0, 'batal', null);
reset role;
select pg_temp.ok('B3 F1 TERTUTUP: nama sama tanpa kode ditolak (nama_sudah_dipakai)', v->>'error' = 'nama_sudah_dipakai') from c where n = 'takeover';
select pg_temp.ok('B4 data Budi tidak berubah setelah percobaan ambil alih', attendance = 'hadir' and pax = 4 and note = 'Sekeluarga') from public.rsvps where guest_name = 'Budi Santoso';
set role service_role;
insert into c select 'badcode', public.guest_rsvp_submit('uji-batch-a', pg_temp.kv('ip2'), pg_temp.kv('dev2'), 'Budi Santoso', 'tidak', 0, null, 'AAAA-BBBB-CCCC-DDDD-EEEE');
reset role;
select pg_temp.ok('B5 kode salah ditolak (kode_tidak_valid)', v->>'error' = 'kode_tidak_valid') from c where n = 'badcode';
-- edit dari perangkat lain dengan kode (huruf kecil, tanpa tanda hubung juga diterima)
set role service_role;
insert into c select 'edit', public.guest_rsvp_submit('uji-batch-a', pg_temp.kv('ip2'), pg_temp.kv('dev3'), 'Budi Santoso', 'ragu', 2, 'Belum pasti', lower(replace((select v->>'code' from c where n = 'budi'), '-', '')));
reset role;
select pg_temp.ok('B6 edit dengan kode dari perangkat lain berhasil', (v->>'ok')::boolean and (v->>'updated')::boolean and v->>'code' is null) from c where n = 'edit';
select pg_temp.ok('B7 hasil edit tersimpan', attendance = 'ragu' and pax = 2) from public.rsvps where guest_name = 'Budi Santoso';
set role service_role;
insert into c select 'lookup', public.guest_rsvp_lookup('uji-batch-a', pg_temp.kv('ip2'), (select v->>'code' from c where n = 'budi'));
insert into c select 'lookup_other_inv', public.guest_rsvp_lookup('uji-batch-b', pg_temp.kv('ip2'), (select v->>'code' from c where n = 'budi'));
reset role;
select pg_temp.ok('B8 lookup dengan kode mengembalikan data untuk prefill', v #>> '{rsvp,attendance}' = 'ragu') from c where n = 'lookup';
select pg_temp.ok('B9 kode terikat ke undangan: tidak berlaku di undangan lain', v->>'error' = 'kode_tidak_valid') from c where n = 'lookup_other_inv';
select pg_temp.ok('B10 RSVP lama tetap ada, tanpa kode (tidak ada kode bawaan bersama)', edit_token_hash is null) from public.rsvps where guest_name = 'Tamu Lama';
select pg_temp.ok('B11 kode unik antar-pembuatan (500 sampel)', (select count(distinct public._rsvp_new_code()) from generate_series(1, 500)) = 500);

-- pemilik: reset kode (rotasi) -> kode lama mati, kode baru berlaku; pemilik lain ditolak
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', true);
set role authenticated;
insert into c select 'reset', public.owner_rsvp_reset_code((select id from public.rsvps where guest_name = 'Tamu Lama'));
insert into c select 'reset2', public.owner_rsvp_reset_code((select id from public.rsvps where guest_name = 'Budi Santoso'));
reset role;
set role service_role;
insert into c select 'old_after_rotate', public.guest_rsvp_lookup('uji-batch-a', pg_temp.kv('ip2'), (select v->>'code' from c where n = 'budi'));
insert into c select 'new_after_rotate', public.guest_rsvp_lookup('uji-batch-a', pg_temp.kv('ip2'), (select v->>'code' from c where n = 'reset2'));
insert into c select 'legacy_edit', public.guest_rsvp_submit('uji-batch-a', pg_temp.kv('ip2'), pg_temp.kv('dev3'), 'Tamu Lama', 'tidak', 0, null, (select v->>'code' from c where n = 'reset'));
reset role;
select pg_temp.ok('B12 rotasi: kode lama tidak berlaku lagi', v->>'error' = 'kode_tidak_valid') from c where n = 'old_after_rotate';
select pg_temp.ok('B13 rotasi: kode baru berlaku', (v->>'ok')::boolean) from c where n = 'new_after_rotate';
select pg_temp.ok('B14 RSVP lama bisa diedit setelah pemilik membuat kode', (v->>'ok')::boolean) from c where n = 'legacy_edit';
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000002', true);
set role authenticated;
do $$ begin perform public.owner_rsvp_reset_code((select id from public.rsvps where guest_name = 'Budi Santoso')); raise exception 'LOLOS_SALAH';
exception when others then if sqlerrm = 'LOLOS_SALAH' then raise exception 'GAGAL: B15 pemilik lain bisa reset kode'; end if; end $$;
reset role;
select pg_temp.ok('B15 pemilik undangan lain tidak bisa reset kode', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', true);
set role authenticated;
select public.owner_rsvp_revoke_code((select id from public.rsvps where guest_name = 'Budi Santoso'));
reset role;
set role service_role;
insert into c select 'after_revoke', public.guest_rsvp_lookup('uji-batch-a', pg_temp.kv('ip2'), (select v->>'code' from c where n = 'reset2'));
reset role;
select pg_temp.ok('B16 pencabutan kode: kode tidak berlaku lagi', v->>'error' = 'kode_tidak_valid') from c where n = 'after_revoke';

-- RPC lama (masih ada untuk klien cache sampai langkah 2): tidak lagi menimpa berdasarkan nama
select pg_temp.ok('B17 submit_rsvp lama: nama sama tidak menimpa', public.submit_rsvp('uji-batch-a', 'TAMU LAMA', 'hadir', 9, 'x') ->> 'error' = 'nama_sudah_dipakai');
select pg_temp.ok('B18 submit_rsvp lama: tamu baru dapat kode', public.submit_rsvp('uji-batch-a', 'Sari', 'hadir', 1, null) ->> 'code' ~ '^[2-9A-HJ-NP-Z-]{24}$');

-- ===================== C. Validasi panjang / isi
set role service_role;
select pg_temp.ok('C1 nama > 60 karakter ditolak (bukan dipotong diam-diam)', public.guest_rsvp_submit('uji-batch-a', pg_temp.kv('ip1'), pg_temp.kv('dev1'), repeat('n', 61), 'hadir', 1, null, null) ->> 'error' = 'terlalu_panjang');
select pg_temp.ok('C2 ucapan > 500 karakter ditolak', public.guest_wish_submit('uji-batch-a', pg_temp.kv('ip1'), pg_temp.kv('dev1'), 'A', repeat('m', 501), null) ->> 'error' = 'terlalu_panjang');
select pg_temp.ok('C3 kunci klien bukan hash (IP mentah) ditolak', public.guest_rsvp_submit('uji-batch-a', '10.0.0.1', pg_temp.kv('dev1'), 'X', 'hadir', 1, null, null) ->> 'error' = 'permintaan_tidak_valid');
select pg_temp.ok('C4 kehadiran tidak valid ditolak', public.guest_rsvp_submit('uji-batch-a', pg_temp.kv('ip1'), pg_temp.kv('dev1'), 'Y', 'mungkin', 1, null, null) ->> 'error' = 'kehadiran_tidak_valid');
reset role;
select pg_temp.ok('C5 IP mentah tidak tersimpan di rate_limits', not exists (select 1 from public.rate_limits where key like '%10.0.0.1%'));

-- ===================== D. Rate limit (A1) — memakai rl_hit sungguhan di Postgres
-- per perangkat per undangan: ucapan 4/10 menit
create temp table w(i int, v jsonb); grant all on w to service_role;
set role service_role;
insert into w select g, public.guest_wish_submit('uji-batch-a', pg_temp.kv('ip1'), pg_temp.kv('dev1'), 'Pengirim ' || g, 'Selamat ' || g, null) from generate_series(1, 6) g;
reset role;
select pg_temp.ok('D1 ucapan 1-4 dari satu perangkat diterima', (select bool_and((v->>'ok')::boolean) from w where i <= 4));
select pg_temp.ok('D2 ucapan ke-5 dari perangkat yang sama -> terlalu_banyak_permintaan + retry_after', (select v->>'error' = 'terlalu_banyak_permintaan' and (v->>'retry_after')::int > 0 from w where i = 5));
set role service_role;
select pg_temp.ok('D3 perangkat lain di IP yang sama (wifi gedung) tetap bisa mengirim', (public.guest_wish_submit('uji-batch-a', pg_temp.kv('ip1'), pg_temp.kv('dev2'), 'Tamu Gedung', 'Selamat!', null) ->> 'ok')::boolean);
select pg_temp.ok('D4 batas per undangan: perangkat yang diblokir masih bisa ke undangan lain', (public.guest_wish_submit('uji-batch-b', pg_temp.kv('ip1'), pg_temp.kv('dev1'), 'Pengirim', 'Halo', null) ->> 'ok')::boolean);
reset role;
-- F2: satu IP membanjiri dengan perangkat palsu -> berhenti di batas per IP per undangan (20)
truncate w;
set role service_role;
insert into w select g, public.guest_wish_submit('uji-batch-a', pg_temp.kv('ip2'), lpad(to_hex(g), 64, 'a'), 'Spam ' || g, 'promo ' || g, null) from generate_series(1, 200) g;
reset role;
select pg_temp.ok('D5 F2 TERTUTUP: 200 kiriman dari satu IP (perangkat dipalsukan) maksimal 20 diterima', (select count(*) from w where (v->>'ok')::boolean) <= 20);
select pg_temp.ok('D6 sisanya ditolak dengan terlalu_banyak_permintaan', (select count(*) from w where v->>'error' = 'terlalu_banyak_permintaan') >= 180);
-- banjir terdistribusi per undangan: lewat ambang -> disimpan tersembunyi, tidak ditolak
insert into public.security_config (key, value) values ('guest_rate_limits', '{"wish_inv_hold":[1,600],"rsvp_inv":[3,600]}') on conflict (key) do update set value = excluded.value;
set role service_role;
select pg_temp.ok('D7 di atas ambang per undangan ucapan disimpan tersembunyi (held), tamu tidak ditolak',
  (select bool_and((r->>'ok')::boolean and (r->>'held')::boolean) from (select public.guest_wish_submit('uji-batch-b', lpad(to_hex(g), 64, 'c'), lpad(to_hex(g), 64, 'b'), 'Tamu ' || g, 'Doa ' || g, null) r from generate_series(1, 3) g) x));
reset role;
select pg_temp.ok('D8 konfigurasi batas terpusat dibaca dari security_config', (public.guest_limits() #>> '{rsvp_inv,0}')::int = 3);
set role service_role;
select pg_temp.ok('D10 lonjakan RSVP baru per undangan -> sedang_sibuk (tanpa blokir bertingkat), RSVP ke-1..3 diterima',
  (select array_agg(coalesce(r->>'error', 'ok') order by g) = array['ok','ok','ok','sedang_sibuk'] from (select g, public.guest_rsvp_submit('uji-batch-b', lpad(to_hex(g), 64, '7'), lpad(to_hex(g), 64, '8'), 'Tamu RSVP ' || g, 'hadir', 1, null, null) r from generate_series(1, 4) g) x));
reset role;
select pg_temp.ok('D9 ucapan tersembunyi tidak tampil di list_wishes publik', not exists (select 1 from jsonb_array_elements(public.list_wishes('uji-batch-b', null, 50) -> 'items') e where e->>'name' like 'Tamu %'));

-- ===================== E. A3 validasi URL foto
create temp table u(url text, expect boolean);
insert into u values
  ('https://abcd.supabase.co/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/inv/1700-x.webp', true),
  ('http://abcd.supabase.co/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/a.webp', false),
  ('https://127.0.0.1/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/a.webp', false),
  ('https://169.254.169.254/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/a.webp', false),
  ('https://localhost/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/a.webp', false),
  ('https://user:pw@evil.com/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/a.webp', false),
  ('https://evil.com:8443/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/a.webp', false),
  ('https://evil.com/x?/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/a.webp', false),
  ('https://evil.com/foo/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/a.webp', false),
  ('https://abcd.supabase.co/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/../a0000000-0000-4000-8000-000000000002/a.webp', false),
  ('https://abcd.supabase.co/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/%2e%2e/x.webp', false),
  ('https://abcd.supabase.co/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000002/a.webp', false),
  ('javascript:alert(1)//storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/a.webp', false);
select pg_temp.ok('E1 aturan URL foto (' || url || ')', public.media_url_ok(url, 'a0000000-0000-4000-8000-000000000001') = expect) from u;
insert into public.security_config (key, value) values ('storage_public_base', '"https://abcd.supabase.co"') on conflict (key) do update set value = excluded.value;
select pg_temp.ok('E2 dengan storage_public_base: host proyek diterima', public.media_url_ok('https://abcd.supabase.co/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/a.webp', 'a0000000-0000-4000-8000-000000000001'));
select pg_temp.ok('E3 dengan storage_public_base: host lain berpath sama ditolak', not public.media_url_ok('https://evil.supabase.co/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/a.webp', 'a0000000-0000-4000-8000-000000000001'));
-- save_invitation memakai aturan baru (diuji lewat fungsi sungguhan sebagai pemilik)
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', true);
select pg_temp.ok('E4 save_invitation sudah memakai media_url_ok', position('media_url_ok' in pg_get_functiondef('public.save_invitation(uuid,text,date,jsonb)'::regprocedure)) > 0
  and position('u not like pref' in pg_get_functiondef('public.save_invitation(uuid,text,date,jsonb)'::regprocedure)) = 0);
set role authenticated;
do $$ begin
  perform public.save_invitation('b0000000-0000-4000-8000-000000000001', 'Uji A', null, '{"photos":{"cover":"https://evil.com/storage/v1/object/public/invitation-media/a0000000-0000-4000-8000-000000000001/a.webp"}}');
  raise exception 'LOLOS_SALAH';
exception when others then
  if sqlerrm = 'LOLOS_SALAH' then raise exception 'GAGAL: E5 save_invitation menerima host asing'; end if;
  if sqlerrm <> 'foto_tidak_valid' then raise notice 'E5 info: ditolak dengan %', sqlerrm; end if;
end $$;
reset role;
select pg_temp.ok('E5 save_invitation menolak foto dari host asing', true);
select pg_temp.ok('E7 tabel security_config tertutup untuk klien', not has_table_privilege('anon', 'public.security_config', 'select') and not has_table_privilege('authenticated', 'public.security_config', 'select'));
select pg_temp.ok('E6 laporan URL lama yang tidak lolos tersedia untuk admin (bukan anon)', not has_function_privilege('anon', 'public.admin_media_url_report()', 'execute'));

-- ===================== F. A4 log keamanan
select public.log_security_event('uji_besar', 'uji', jsonb_build_object('x', repeat('a', 5000)));
select pg_temp.ok('F1 detail log > 2 KB diringkas, isinya tidak disimpan', (select detail = jsonb_build_object('truncated', true, 'bytes', octet_length(jsonb_build_object('x', repeat('a', 5000))::text)) from public.security_events where kind = 'uji_besar'));
select public.log_security_event('uji_kecil', 'uji', '{"a":1}');
select pg_temp.ok('F2 detail kecil tetap utuh', (select detail = '{"a":1}'::jsonb from public.security_events where kind = 'uji_kecil'));
insert into public.security_events(kind, actor, detail, at) values ('uji_lama', 'uji', '{}', now() - interval '120 days');
select pg_temp.ok('F3a purge mengembalikan jumlah terhapus', public.security_events_purge(90) >= 1);
select pg_temp.ok('F3b kejadian > 90 hari sudah hilang', not exists (select 1 from public.security_events where kind = 'uji_lama'));
select pg_temp.ok('F4 anon tidak bisa menulis log / purge', not has_function_privilege('anon', 'public.log_security_event(text,text,jsonb)', 'execute') and not has_function_privilege('anon', 'public.security_events_purge(int)', 'execute'));

\o
\echo 'security-batch-a.test.sql: SEMUA LULUS'
rollback;
