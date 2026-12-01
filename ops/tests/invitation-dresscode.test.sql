-- Uji DB Dress Code (backend/invitation-dresscode.sql): kunci diizinkan untuk Essential/Luxe, lolos filter undangan publik,
-- tersimpan lewat save_invitation, venue Luxe hanya menerima bila enabled, dan kunci lain tetap ditolak.
\set ON_ERROR_STOP on
\set QUIET on
begin;
delete from auth.users where email like 'dc.%@uji.nusamora.test';
create temp table ids (k text primary key, v uuid); grant all on ids to public;
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claim.sub', u::text, false); perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, false); set role authenticated; end $$;
create or replace function pg_temp.as_anon() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claim.sub', '', false); perform set_config('request.jwt.claims', '', false); set role anon; end $$;
grant execute on function pg_temp.as_user(uuid), pg_temp.as_anon() to public;
create or replace function pg_temp.ok(n text, c boolean) returns void language plpgsql as $$ begin if c is not true then raise exception 'GAGAL: %', n; end if; raise notice 'LULUS  %', n; end $$;
grant execute on function pg_temp.ok(text, boolean) to public;
create or replace function pg_temp.err(sql text) returns text language plpgsql as $$ begin execute sql; return 'LOLOS'; exception when others then return sqlerrm; end $$;
grant execute on function pg_temp.err(text) to public;

select pg_temp.ok('A1 pkg_keys essential/luxe/signature memuat dresscode', 'dresscode' = all (array[(select 'dresscode' where 'dresscode' = any (public.pkg_keys('essential'))), (select 'dresscode' where 'dresscode' = any (public.pkg_keys('luxe'))), (select 'dresscode' where 'dresscode' = any (public.pkg_keys('signature')))]));
select pg_temp.ok('A2 kunci tak dikenal tetap tidak diizinkan', not ('sembarang' = any (public.pkg_keys('essential'))));

do $$ declare o uuid := gen_random_uuid(); e uuid; l uuid; tpl_e text; tpl_l text; begin
  insert into auth.users (id, email) values (o, 'dc.owner@uji.nusamora.test');
  select slug into tpl_e from public.templates where package_type = 'essential' and status = 'published' limit 1;
  select slug into tpl_l from public.templates where package_type = 'luxe' and status = 'published' limit 1;
  if tpl_e is null or tpl_l is null then raise exception 'template uji tidak tersedia (essential=%, luxe=%)', tpl_e, tpl_l; end if;
  insert into public.invitations (user_id, title, status, slug, plan_id, package_type, template_id, category, experience, expires_at, content) values (o, 'E', 'draft', 'dc-ess', 'essential', 'essential', tpl_e, 'wedding', '2d', now() + interval '30 days', '{}') returning invitations.id into e;
  insert into public.invitations (user_id, title, status, slug, plan_id, package_type, template_id, category, experience, expires_at, content) values (o, 'L', 'draft', 'dc-luxe', 'luxe', 'luxe', tpl_l, 'wedding', 'live', now() + interval '30 days', '{}') returning invitations.id into l;
  insert into ids values ('o', o), ('e', e), ('l', l);
end $$;

select pg_temp.as_user((select v from ids where k='o'));
select public.save_invitation((select v from ids where k='e'), 'E', null, '{"names":{"a":"A","b":"B"},"dresscode":{"enabled":true,"title":"Earth tone","men":"Batik","palette":[{"name":"Sage","color":"#9CAF88"}]}}'::jsonb);
reset role;
select pg_temp.ok('B1 Essential menyimpan dresscode lewat save_invitation', (select content #>> '{dresscode,title}' from public.invitations where slug = 'dc-ess') = 'Earth tone');
select pg_temp.as_user((select v from ids where k='o'));
select pg_temp.ok('B2 kunci tak dikenal tetap ditolak', pg_temp.err($q$select public.save_invitation((select v from ids where k='e'), 'E', null, '{"sembarang":1}'::jsonb)$q$) like '%konten_tidak_sesuai_paket%');
reset role;
update public.invitations set status = 'aktif', published_at = now() where slug in ('dc-ess', 'dc-luxe');
select pg_temp.as_anon();
select pg_temp.ok('C1 undangan publik Essential membawa dresscode (lolos filter pkg_keys)', (public.get_public_invitation('dc-ess') #>> '{content,dresscode,palette,0,color}') = '#9CAF88');
reset role;
select pg_temp.as_user((select v from ids where k='o'));
select public.save_invitation((select v from ids where k='l'), 'L', null, '{"names":{"a":"A"},"dresscode":{"enabled":true,"title":"Putih gading","avoid":"Hitam"}}'::jsonb);
reset role;
select pg_temp.ok('C2 undangan publik Luxe membawa dresscode', (public.get_public_invitation('dc-luxe') #>> '{content,dresscode,title}') = 'Putih gading');
-- venue Luxe (token tamu)
insert into public.invitation_guests (invitation_id, name) values ((select v from ids where k='l'), 'Siti');
create temp table tk2 as select token t from public.invitation_guests where name = 'Siti' and invitation_id = (select v from ids where k='l') limit 1; grant select on tk2 to public;
select pg_temp.as_anon();
select pg_temp.ok('D1 live_invitation mengirim dresscode bila enabled', (public.live_invitation((select t from tk2)) #>> '{dresscode,title}') = 'Putih gading');
reset role;
update public.invitations set content = jsonb_set(content, '{dresscode,enabled}', 'false') where slug = 'dc-luxe';
select pg_temp.as_anon();
select pg_temp.ok('D2 enabled=false: live_invitation tidak mengirim dresscode (null)', (public.live_invitation((select t from tk2))->'dresscode') = 'null'::jsonb);
select pg_temp.ok('D3 token salah tetap null', public.live_invitation('00000000000000000000000000000000') is null);
reset role;
rollback;
\echo SEMUA LULUS: invitation-dresscode
