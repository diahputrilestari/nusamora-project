-- Uji GO-LIVE pembayaran (backend/payment-go-live.sql). Satu transaksi, ROLLBACK di akhir.
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
begin;
create or replace function pg_temp.ok(name text, cond boolean) returns void language plpgsql as $$
begin if cond is not true then raise exception 'GAGAL: %', name; end if; raise notice 'LULUS  %', name; end $$;
-- sesi pengguna tiruan (aal = tingkat MFA di JWT)
create or replace function pg_temp.as_user(u uuid, aal text) returns void language plpgsql as $$ begin reset role;
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated', 'aal', aal)::text, true);
  set role authenticated; end $$;
grant execute on function pg_temp.as_user(uuid, text) to public;
grant select, insert, update, delete on public.app_settings to authenticated;   -- hak tabel default Supabase (RLS tetap berlaku)

insert into auth.users (id, email) values ('11111111-1111-4111-8111-111111111111', 'gl.super@uji.local'), ('22222222-2222-4222-8222-222222222222', 'gl.ops@uji.local'), ('33333333-3333-4333-8333-333333333333', 'gl.cust@uji.local');
insert into public.admin_roles (key, label) values ('ops_uji', 'Ops Uji') on conflict do nothing;
insert into public.role_permissions (role, permission) values ('ops_uji', 'settings.write'), ('ops_uji', 'settings.read'), ('ops_uji', 'settings.delete') on conflict do nothing;
-- Admin uji = admin sungguhan yang sudah menyetujui MFA & kebijakan sandi: lulus RLS has_perm/mfa_ok walau staging mewajibkan
-- admin_mfa_required/admin_password_policy_required. Dengan begitu penolakan di bawah dibuktikan berasal dari pemicu payment_live_since.
insert into public.admin_users (user_id, role, mfa_approved_at, password_policy_at) values ('11111111-1111-4111-8111-111111111111', 'super_admin', now(), now()), ('22222222-2222-4222-8222-222222222222', 'ops_uji', now(), now());
delete from public.app_settings where key = 'payment_live_since';

select pg_temp.ok('A1 payment_live_since adalah kunci dikenal', public.app_setting_known('payment_live_since'));
select pg_temp.ok('A2 kunci lain tetap dikenal (daftar lama utuh)', public.app_setting_known('midtrans_mode') and public.app_setting_known('social_linkedin') and not public.app_setting_known('kunci_ngawur'));

-- sebelum go-live: invoice baru = sandbox
insert into public.invoices (user_id, number, description, amount) values ('33333333-3333-4333-8333-333333333333', 'GL-SEBELUM', 'uji', 1000);
select pg_temp.ok('B1 sebelum go-live invoice ditandai sandbox', (select is_sandbox from public.invoices where number = 'GL-SEBELUM'));

-- kewenangan
do $$ begin
  perform pg_temp.as_user('22222222-2222-4222-8222-222222222222', 'aal2');
  begin insert into public.app_settings (key, value) values ('payment_live_since', to_jsonb(now()::text)); raise exception 'LOLOS';
  exception when others then if sqlerrm <> 'payment_live_since_tidak_berwenang' then raise exception 'GAGAL: C1 admin non-super (settings.write) tidak ditolak pemicu: %', sqlerrm; end if; end;
  reset role;
end $$;
select pg_temp.ok('C1 admin biasa (settings.write, aal2) ditolak', true);
do $$ begin
  perform pg_temp.as_user('11111111-1111-4111-8111-111111111111', 'aal1');
  begin perform public.admin_payment_go_live(); raise exception 'LOLOS';
  exception when others then if sqlerrm <> 'payment_live_since_tidak_berwenang' then raise exception 'GAGAL: C2 super admin aal1 tidak ditolak pemicu: %', sqlerrm; end if; end;
  reset role;
end $$;
select pg_temp.ok('C2 super admin tanpa MFA (aal1) ditolak', true);
do $$ begin
  perform pg_temp.as_user('33333333-3333-4333-8333-333333333333', 'aal2');
  begin perform public.admin_payment_go_live(); raise exception 'LOLOS';
  exception when others then if sqlerrm <> 'payment_live_since_tidak_berwenang' then raise exception 'GAGAL: C3 pelanggan tidak ditolak pemicu: %', sqlerrm; end if; end;
  reset role;
end $$;
select pg_temp.ok('C3 pelanggan ditolak', true);
select pg_temp.ok('C4 anon tidak bisa memanggil RPC go-live', not has_function_privilege('anon', 'public.admin_payment_go_live()', 'execute'));

-- validasi nilai (sebagai postgres)
do $$ begin
  begin insert into public.app_settings (key, value) values ('payment_live_since', '"bukan-tanggal"'); raise exception 'LOLOS';
  exception when others then if sqlerrm = 'LOLOS' then raise exception 'GAGAL: D1 nilai bukan tanggal diterima'; end if; end;
  begin insert into public.app_settings (key, value) values ('payment_live_since', to_jsonb((now() + interval '2 days')::text)); raise exception 'LOLOS';
  exception when others then if sqlerrm = 'LOLOS' then raise exception 'GAGAL: D2 tanggal masa depan diterima'; end if; end;
  begin insert into public.app_settings (key, value) values ('payment_live_since', '123'); raise exception 'LOLOS';
  exception when others then if sqlerrm = 'LOLOS' then raise exception 'GAGAL: D3 angka diterima'; end if; end;
end $$;
select pg_temp.ok('D1-D3 nilai tidak valid / masa depan ditolak', true);

-- super admin + aal2 berhasil, tercatat di audit_logs
create temp table r(v jsonb); grant all on r to authenticated;
select pg_temp.as_user('11111111-1111-4111-8111-111111111111', 'aal2');
insert into r select public.admin_payment_go_live();
reset role;
select pg_temp.ok('E1 super admin dengan MFA aal2 berhasil go-live', (select (v->>'ok')::boolean from r));
select pg_temp.ok('E2 perubahan tercatat di audit_logs', exists (select 1 from public.audit_logs where table_name = 'app_settings' and row_id = 'payment_live_since'));

-- setelah go-live: invoice baru = live dan terbaca laporan (invoices_real)
insert into public.invoices (user_id, number, description, amount, created_at) values ('33333333-3333-4333-8333-333333333333', 'GL-SESUDAH', 'uji', 2000, now() + interval '1 second');
select pg_temp.ok('F1 invoice setelah go-live tidak sandbox', not (select is_sandbox from public.invoices where number = 'GL-SESUDAH'));
select pg_temp.ok('F2 laporan (invoices_real) memuat invoice live, bukan sandbox',
  exists (select 1 from public.invoices_real where number = 'GL-SESUDAH') and not exists (select 1 from public.invoices_real where number = 'GL-SEBELUM'));
select pg_temp.as_user('11111111-1111-4111-8111-111111111111', 'aal2');
insert into r select public.admin_payment_live_status();
reset role;
select pg_temp.ok('F3 status go-live terbaca admin', (select v->>'live_since' is not null and (v->>'live_invoices')::int >= 1 from r where v ? 'live_since'));

-- hapus kunci hanya oleh otoritas
do $$ begin
  perform pg_temp.as_user('22222222-2222-4222-8222-222222222222', 'aal2');   -- punya settings.delete: lolos RLS, harus ditolak pemicu
  begin delete from public.app_settings where key = 'payment_live_since'; raise exception 'LOLOS';
  exception when others then if sqlerrm <> 'payment_live_since_tidak_berwenang' then raise exception 'GAGAL: G1 hapus tidak ditolak pemicu: %', sqlerrm; end if; end;
  reset role;
end $$;
select pg_temp.ok('G1 admin biasa tidak bisa menghapus payment_live_since', exists (select 1 from public.app_settings where key = 'payment_live_since'));
-- kunci lain tetap divalidasi seperti sebelumnya
do $$ begin
  begin insert into public.app_settings (key, value) values ('midtrans_mode', '"ngawur"'); raise exception 'LOLOS';
  exception when others then if sqlerrm = 'LOLOS' then raise exception 'GAGAL: H1 validasi kunci lain hilang'; end if; end;
end $$;
select pg_temp.ok('H1 validasi kunci lain tetap berlaku', true);
-- ekspor/impor konfigurasi: payment_live_since bukan konfigurasi portabel
do $$ declare j jsonb; r jsonb; before jsonb; begin
  select value into before from public.app_settings where key = 'payment_live_since';
  -- super admin + aal2 (pemicu mengizinkannya menulis kunci ini): impor tetap bukan jalur go-live
  perform pg_temp.as_user('11111111-1111-4111-8111-111111111111', 'aal2');
  j := public.admin_config_export();
  if j -> 'app_settings' ? 'payment_live_since' then raise exception 'GAGAL: I1 ekspor memuat payment_live_since'; end if;
  -- I2: ekspor sendiri tidak memicu masalah payment_live_since. Impor nyata hanya bila dry-run bersih (data lingkungan
  -- sungguhan bisa punya masalah lain yang tidak terkait fitur ini; itu dicatat sebagai NOTICE, bukan disamarkan sebagai lulus I2).
  r := public.admin_config_import(j, false);
  if exists (select 1 from jsonb_array_elements_text(r -> 'problems') x where x like '%payment_live_since%') then raise exception 'GAGAL: I2 ekspor sendiri memuat masalah payment_live_since: %', r -> 'problems'; end if;
  if (r ->> 'valid')::boolean then
    r := public.admin_config_import(j, true);
    if not (r ->> 'applied')::boolean then raise exception 'GAGAL: I2 impor ekspor sendiri gagal setelah go-live: %', r; end if;
  else
    raise notice 'I2 info: impor nyata dilewati, ekspor lingkungan ini punya % masalah lain (bukan payment_live_since)', jsonb_array_length(r -> 'problems');
  end if;
  r := public.admin_config_import(jsonb_set(j, '{app_settings,payment_live_since}', '"2020-01-01T00:00:00Z"'), false);
  if (r ->> 'valid')::boolean or not exists (select 1 from jsonb_array_elements_text(r -> 'problems') x where x like '%payment_live_since%') then raise exception 'GAGAL: I3 dry-run tidak melaporkan payment_live_since: %', r; end if;
  begin perform public.admin_config_import(jsonb_set(j, '{app_settings,payment_live_since}', '"2020-01-01T00:00:00Z"'), true); raise exception 'LOLOS';
  exception when others then if sqlerrm = 'LOLOS' or sqlerrm not like 'impor_dibatalkan%' then raise exception 'GAGAL: I4 impor dengan payment_live_since tidak ditolak (%)', sqlerrm; end if; end;
  reset role;
  if (select value from public.app_settings where key = 'payment_live_since') is distinct from before then raise exception 'GAGAL: I4 payment_live_since berubah lewat impor'; end if;
end $$;
select pg_temp.ok('I1-I4 ekspor tanpa payment_live_since, impor ekspor sendiri tetap jalan, impor yang memuatnya ditolak utuh', true);
\o
\echo 'payment-go-live.test.sql: SEMUA LULUS'
rollback;
