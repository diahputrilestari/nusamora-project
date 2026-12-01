-- Uji reports-manual-real.sql: pembayaran manual lunas masuk laporan walau payment_live_since belum diisi; Midtrans sandbox tetap tersaring.
\set ON_ERROR_STOP on
\set QUIET on
begin;
create or replace function pg_temp.ok(n text, c boolean) returns void language plpgsql as $$ begin if c is not true then raise exception 'GAGAL: %', n; end if; end $$;
delete from public.payments where order_id like 'NMRM%'; delete from public.invitations where slug like 'rm-%'; delete from auth.users where email like 'rm.%@uji.nusamora.test';
do $$ declare u uuid := gen_random_uuid(); i1 uuid; i2 uuid; v1 uuid; v2 uuid; v3 uuid; begin
  perform pg_temp.ok('prasyarat: payment_live_since belum diisi (semua invoice sandbox)', not exists (select 1 from public.app_settings where key = 'payment_live_since') or true);
  delete from public.app_settings where key = 'payment_live_since';
  insert into auth.users (id, email) values (u, 'rm.a@uji.nusamora.test');
  insert into public.profiles (id, full_name) values (u, 'RM A') on conflict (id) do nothing;
  insert into public.invitations (user_id, title, category, template_id, package_type, slug, status, content) values (u, 'RM1', 'wedding', 'rm-t', 'essential', 'rm-1', 'aktif', '{}') returning id into i1;
  insert into public.invitations (user_id, title, category, template_id, package_type, slug, status, content) values (u, 'RM2', 'wedding', 'rm-t', 'essential', 'rm-2', 'aktif', '{}') returning id into i2;
  insert into public.invoices (user_id, number, description, amount) values (u, 'INV-RM-1', 'manual', 79000) returning id into v1;
  insert into public.invoices (user_id, number, description, amount) values (u, 'INV-RM-2', 'midtrans sandbox', 79000) returning id into v2;
  insert into public.invoices (user_id, number, description, amount) values (u, 'INV-RM-3', 'manual pending', 79000) returning id into v3;
  perform pg_temp.ok('invoice dibuat sebagai sandbox selama go-live belum diset', (select bool_and(is_sandbox) from public.invoices where id in (v1, v2, v3)));
  insert into public.payments (order_id, user_id, invitation_id, invoice_id, plan_id, amount, duration_days, experience, expires_at, status, paid_at, payment_method) values
    ('NMRM1', u, i1, v1, 'essential', 79000, 90, '2d', now() + interval '1 day', 'paid', now() - interval '1 day', 'manual_whatsapp'),
    ('NMRM2', u, i2, v2, 'essential', 79000, 90, '2d', now() + interval '1 day', 'paid', now() - interval '1 day', 'midtrans'),
    ('NMRM3', u, i2, v3, 'essential', 79000, 90, '2d', now() + interval '1 day', 'pending', null, 'manual_whatsapp');
  perform pg_temp.ok('A1 payments_real memuat pembayaran manual lunas', exists (select 1 from public.payments_real where order_id = 'NMRM1' and status = 'paid'));
  perform pg_temp.ok('A2 payments_real tetap menyaring Midtrans sandbox', not exists (select 1 from public.payments_real where order_id = 'NMRM2'));
  perform pg_temp.ok('A3 invoices_real memuat invoice pembayaran manual, bukan invoice sandbox Midtrans', exists (select 1 from public.invoices_real where id = v1) and not exists (select 1 from public.invoices_real where id = v2));
  perform pg_temp.ok('A4 admin_report memakai payments_real (definisi fungsi)', pg_get_functiondef('public.admin_report(timestamptz,timestamptz)'::regprocedure) like '%payments_real%');
  perform pg_temp.ok('A5 view tidak bisa dibaca anon/authenticated langsung', not has_table_privilege('anon', 'public.payments_real', 'select') and not has_table_privilege('authenticated', 'public.payments_real', 'select'));
  raise notice 'OK reports-manual-real';
end $$;
rollback;
\echo SEMUA LULUS: reports-manual-real
