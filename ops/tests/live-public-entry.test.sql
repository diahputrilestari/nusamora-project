-- Uji DB tamu umum Live Guest (backend/live-public-entry.sql): hanya undangan live aktif, token tamu umum bisa masuk venue,
-- tidak tampil/dihitung di sisi pemilik, batas per undangan, anon tidak bisa membaca/menulis tabel, tamu bertautan pribadi tidak berubah.
\set ON_ERROR_STOP on
\set QUIET on
begin;
delete from auth.users where email like 'lp.%@uji.nusamora.test';
delete from public.invitations where slug like 'lp-%';
delete from public.rate_limits where key like 'live-public%';
create temp table ids (k text primary key, v uuid); grant all on ids to public;
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claim.sub', u::text, false); perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, false); set role authenticated; end $$;
create or replace function pg_temp.as_anon() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claim.sub', '', false); perform set_config('request.jwt.claims', '', false); set role anon; end $$;
grant execute on function pg_temp.as_user(uuid), pg_temp.as_anon() to public;
create or replace function pg_temp.ok(n text, c boolean) returns void language plpgsql as $$ begin if c is not true then raise exception 'GAGAL: %', n; end if; raise notice 'LULUS  %', n; end $$;
grant execute on function pg_temp.ok(text, boolean) to public;
create or replace function pg_temp.err(sql text) returns text language plpgsql as $$ begin execute sql; return 'LOLOS'; exception when others then return sqlerrm; end $$;
grant execute on function pg_temp.err(text) to public;

do $$ declare o uuid := gen_random_uuid(); a uuid; b uuid; c uuid; d uuid; e uuid; begin
  insert into auth.users (id, email) values (o, 'lp.owner@uji.nusamora.test');
  insert into public.invitations (user_id, title, status, slug, plan_id, experience, expires_at, content) values (o, 'Live', 'aktif', 'lp-live', 'luxe', 'live', now() + interval '30 days', '{}') returning invitations.id into a;
  insert into public.invitations (user_id, title, status, slug, plan_id, experience, expires_at, content) values (o, '2D', 'aktif', 'lp-dua-d', 'essential', '2d', now() + interval '30 days', '{}') returning invitations.id into b;
  insert into public.invitations (user_id, title, status, slug, plan_id, experience, expires_at, content) values (o, 'Draft', 'draft', 'lp-draft', 'luxe', 'live', now() + interval '30 days', '{}') returning invitations.id into c;
  insert into public.invitations (user_id, title, status, slug, plan_id, experience, expires_at, content) values (o, 'Lewat', 'aktif', 'lp-lewat', 'luxe', 'live', now() - interval '1 day', '{}') returning invitations.id into d;
  insert into public.invitations (user_id, title, status, slug, plan_id, experience, expires_at, content) values (o, 'Penuh', 'aktif', 'lp-penuh', 'luxe', 'live', now() + interval '30 days', '{}') returning invitations.id into e;
  insert into ids values ('o', o), ('a', a), ('b', b), ('c', c), ('d', d), ('e', e);
end $$;

select pg_temp.as_anon();
create temp table tk (k text primary key, v text); grant all on tk to public;
select pg_temp.ok('A1 anon mendapat token 32 heksadesimal untuk undangan live aktif', (select public.live_public_entry('lp-live')) ~ '^[0-9a-f]{32}$');
insert into tk select 't1', public.live_public_entry('lp-live');
select pg_temp.ok('A2 tiap panggilan membuat identitas tamu baru (token berbeda)', (select v from tk where k = 't1') <> public.live_public_entry('lp-live'));
select pg_temp.ok('A3 undangan 2D tidak diberi token (null)', public.live_public_entry('lp-dua-d') is null);
select pg_temp.ok('A4 draft tidak diberi token', public.live_public_entry('lp-draft') is null);
select pg_temp.ok('A5 kedaluwarsa tidak diberi token', public.live_public_entry('lp-lewat') is null);
select pg_temp.ok('A6 slug tidak dikenal atau format salah -> null, bukan galat', public.live_public_entry('tidak-ada') is null and public.live_public_entry('A; drop') is null and public.live_public_entry(null) is null);
select pg_temp.ok('A7 tamu umum mengganti nama sendiri (dirapikan) lewat live_set_name', public.live_set_name((select v from tk where k = 't1'), '  Budi   Santoso ') and not public.live_set_name((select v from tk where k = 't1'), '   ') and not public.live_set_name('ffffffffffffffffffffffffffffffff', 'X'));
reset role;
select pg_temp.ok('A8 nama tersimpan di invitation_guests', (select name from public.invitation_guests where token = (select v from tk where k = 't1')) = 'Budi Santoso');
select pg_temp.as_anon();
select pg_temp.ok('A7 anon tidak bisa membaca tabel tamu', pg_temp.err('select count(*) from public.invitation_guests') like '%permission denied%');
select pg_temp.ok('A8 anon tidak bisa menyisipkan langsung', pg_temp.err($q$insert into public.invitation_guests (invitation_id, name, public_entry) values ((select v from ids where k='a'), 'x', true)$q$) like '%permission denied%');

-- token tamu umum benar-benar bisa masuk venue (rantai yang sama dengan tamu bertautan pribadi)
select pg_temp.ok('B1 guest_open menerima token tamu umum (nama sudah diganti A7)', (public.guest_open((select v from tk where k = 't1'))->>'name') = 'Budi Santoso');
select pg_temp.ok('B2 live_config mengembalikan konfigurasi (token valid)', public.live_config((select v from tk where k = 't1')) is not null);
select pg_temp.ok('B3 live_join berhasil (ok=true) lewat token tamu umum', (public.live_join((select v from tk where k = 't1'))->>'ok')::boolean);

-- sisi pemilik
reset role;
create temp table pre as select count(*) n from public.invitation_guests where invitation_id = (select v from ids where k='a') and public_entry;
grant select on pre to public;
select pg_temp.as_user((select v from ids where k='o'));
select pg_temp.ok('C1 pemilik tidak melihat tamu umum di daftar tamunya (RLS)', (select count(*) from public.invitation_guests where invitation_id = (select v from ids where k='a')) = 0);
select public.guest_add((select v from ids where k='a'), 'Budi', null);
select pg_temp.ok('C2 tamu yang dibuat pemilik tetap terlihat (tepat 1)', (select count(*) from public.invitation_guests where invitation_id = (select v from ids where k='a')) = 1);
select pg_temp.ok('C3 guest_stats tidak menghitung tamu umum (total = 1)', ((public.guest_stats((select v from ids where k='a')))->>'total')::int = 1);
reset role;
select pg_temp.ok('C4 tamu umum tersimpan di tabel (>= 2 baris, public_entry)', (select n from pre) >= 2);

-- batas
insert into public.invitation_guests (invitation_id, name, public_entry) select (select v from ids where k='e'), 'Tamu', true from generate_series(1, 500);
select pg_temp.as_anon();
select pg_temp.ok('D1 batas 500 tamu umum per undangan -> ruangan_penuh', pg_temp.err($q$select public.live_public_entry('lp-penuh')$q$) like '%ruangan_penuh%');
select pg_temp.ok('D2 undangan lain tidak terpengaruh', public.live_public_entry('lp-live') ~ '^[0-9a-f]{32}$');
reset role;
-- tamu umum tidak menghabiskan kuota 1000 tamu pemilik
select pg_temp.as_user((select v from ids where k='o'));
select public.guest_add((select v from ids where k='e'), 'Siti', null);
select pg_temp.ok('D3 pemilik masih bisa menambah tamu saat 500 tamu umum ada', (select count(*) from public.invitation_guests where invitation_id = (select v from ids where k='e')) = 1);
reset role;
-- batas laju per undangan
delete from public.rate_limits where key like 'live-public%';
select pg_temp.as_anon();
do $$ declare i int; r text; begin
  for i in 1..121 loop begin perform public.live_public_entry('lp-live'); exception when others then r := sqlerrm; exit; end; end loop;
  if r is null or r not like '%terlalu_banyak_permintaan%' then raise exception 'GAGAL: E1 batas laju per undangan tidak aktif (%)', r; end if; raise notice 'LULUS  E1 batas laju 120/jam per undangan -> terlalu_banyak_permintaan'; end $$;
reset role;
select pg_temp.ok('F1 idempoten: dijalankan ulang tidak mengubah hak (policy tunggal)', (select count(*) from pg_policies where tablename = 'invitation_guests' and policyname = 'pemilik baca') = 1);
rollback;
\echo SEMUA LULUS: live-public-entry
