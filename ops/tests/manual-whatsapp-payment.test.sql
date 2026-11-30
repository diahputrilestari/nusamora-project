-- Uji pembayaran manual WhatsApp (backend/manual-whatsapp-payment.sql). Satu transaksi, ROLLBACK di akhir.
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
begin;
create or replace function pg_temp.ok(name text, cond boolean) returns void language plpgsql as $$
begin if cond is not true then raise exception 'GAGAL: %', name; end if; raise notice 'LULUS  %', name; end $$;
create or replace function pg_temp.as_user(u uuid, aal text) returns void language plpgsql as $$ begin reset role;
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated', 'aal', aal)::text, true);
  set role authenticated; end $$;
grant execute on function pg_temp.as_user(uuid, text) to public;
create or replace function pg_temp.err(sql text) returns text language plpgsql as $$
begin execute sql; return 'LOLOS'; exception when others then return sqlerrm; end $$;
grant execute on function pg_temp.err(text) to public;

insert into auth.users (id, email) values ('a1111111-1111-4111-8111-111111111111', 'mw.super@uji.local'), ('a2222222-2222-4222-8222-222222222222', 'mw.view@uji.local'),
  ('a3333333-3333-4333-8333-333333333333', 'mw.cust@uji.local'), ('a4444444-4444-4444-8444-444444444444', 'mw.lain@uji.local');
insert into public.admin_roles (key, label) values ('viewer_uji_mw', 'Viewer Uji') on conflict do nothing;
insert into public.role_permissions (role, permission) values ('viewer_uji_mw', 'transactions.read') on conflict do nothing;
insert into public.admin_users (user_id, role, mfa_approved_at, password_policy_at) values ('a1111111-1111-4111-8111-111111111111', 'super_admin', now(), now()), ('a2222222-2222-4222-8222-222222222222', 'viewer_uji_mw', now(), now());
insert into public.invitations (id, user_id, title, slug, status, package_type, template_id, category)
values ('b1111111-1111-4111-8111-111111111111', 'a3333333-3333-4333-8333-333333333333', 'Uji Manual', 'uji-manual-wa', 'draft', 'essential', 'jawa-tengah-2d', 'wedding');
-- kelengkapan isi diuji di suite lain; di sini dianggap lengkap
create or replace function public.publish_issues(i public.invitations, p_plan text) returns text[] language sql as $$ select '{}'::text[] $$;

-- A. pelanggan membuat pesanan manual
select pg_temp.as_user('a3333333-3333-4333-8333-333333333333', 'aal1');
create temp table r1 as select public.request_manual_payment('b1111111-1111-4111-8111-111111111111', 'essential') as r;
reset role;
select pg_temp.ok('A1 pesanan dibuat', (select (r->>'ok')::boolean from r1));
select pg_temp.ok('A2 harga dari server (79000)', (select (r->>'amount')::numeric = 79000 from r1));
select pg_temp.ok('A3 tanpa email/nama/token di respons', (select not (r ? 'email') and not (r ? 'snap_token') and not (r ? 'redirect_url') from r1));
select pg_temp.ok('A4 metode manual_whatsapp, pending, undangan menunggu pembayaran',
  (select payment_method = 'manual_whatsapp' and status = 'pending' from public.payments where order_id = (select r->>'order_id' from r1))
  and (select status = 'menunggu_pembayaran' from public.invitations where id = 'b1111111-1111-4111-8111-111111111111'));
select pg_temp.as_user('a3333333-3333-4333-8333-333333333333', 'aal1');
create temp table r2 as select public.request_manual_payment('b1111111-1111-4111-8111-111111111111', 'essential') as r;
reset role;
select pg_temp.ok('A5 klik ulang memakai pesanan yang sama', (select (r->>'reuse')::boolean and r->>'order_id' = (select r->>'order_id' from r1) from r2));
select pg_temp.ok('A6 undangan orang lain ditolak', (select pg_temp.err($q$ select pg_temp.as_user('a4444444-4444-4444-8444-444444444444','aal1'); select public.request_manual_payment('b1111111-1111-4111-8111-111111111111','essential') $q$) = 'LOLOS')
  and (select count(*) = 1 from public.payments where invitation_id = 'b1111111-1111-4111-8111-111111111111'));
reset role;
select pg_temp.ok('A7 anon tidak bisa', pg_temp.err($q$ set role anon; select public.request_manual_payment('b1111111-1111-4111-8111-111111111111','essential') $q$) like '%permission denied%');
reset role;

-- B. penjaga: pesanan manual tidak bisa diberi Snap, metode terkunci
select pg_temp.ok('B1 token Snap ditolak', pg_temp.err(format($q$ update public.payments set snap_token = 'x' where order_id = %L $q$, (select r->>'order_id' from r1))) = 'pesanan_manual_tanpa_midtrans');
select pg_temp.ok('B2 metode tidak bisa dikembalikan ke midtrans', pg_temp.err(format($q$ update public.payments set payment_method = 'midtrans' where order_id = %L $q$, (select r->>'order_id' from r1))) = 'metode_pembayaran_terkunci');

-- C. verifikasi admin
select pg_temp.ok('C1 pelanggan tidak bisa memverifikasi', pg_temp.err(format($q$ select pg_temp.as_user('a3333333-3333-4333-8333-333333333333','aal1'); select public.admin_manual_verify(%L, 'transfer BCA') $q$, (select r->>'order_id' from r1))) = 'akses_ditolak');
reset role;
select pg_temp.ok('C2 admin tanpa transactions.write ditolak', pg_temp.err(format($q$ select pg_temp.as_user('a2222222-2222-4222-8222-222222222222','aal2'); select public.admin_manual_verify(%L, 'transfer BCA') $q$, (select r->>'order_id' from r1))) = 'akses_ditolak');
reset role;
select pg_temp.ok('C3 viewer boleh melihat daftar menunggu', pg_temp.err($q$ select pg_temp.as_user('a2222222-2222-4222-8222-222222222222','aal2'); select public.admin_manual_pending() $q$) = 'LOLOS');
reset role;
select pg_temp.ok('C4 catatan wajib', pg_temp.err(format($q$ select pg_temp.as_user('a1111111-1111-4111-8111-111111111111','aal2'); select public.admin_manual_verify(%L, 'ok') $q$, (select r->>'order_id' from r1))) = 'catatan_wajib');
reset role;
select pg_temp.as_user('a1111111-1111-4111-8111-111111111111', 'aal2');
create temp table v1 as select public.admin_manual_pending() as l, public.admin_manual_verify((select r->>'order_id' from r1), 'BCA 30/11 a.n. Uji Rp79.000') as r;
reset role;
select pg_temp.ok('C5 daftar menunggu memuat pesanan', (select jsonb_array_length(l) >= 1 and l @> jsonb_build_array(jsonb_build_object('order_id', (select r->>'order_id' from r1))) from v1));
select pg_temp.ok('C6 lunas: payment paid, invoice lunas, undangan aktif dengan masa aktif',
  (select status = 'paid' and paid_at is not null from public.payments where order_id = (select r->>'order_id' from r1))
  and (select i.status = 'lunas' from public.invoices i join public.payments p on p.invoice_id = i.id where p.order_id = (select r->>'order_id' from r1))
  and (select status = 'aktif' and expires_at > now() + interval '89 days' and public_url = 'https://nusamora.com/uji-manual-wa' from public.invitations where id = 'b1111111-1111-4111-8111-111111111111'));
select pg_temp.ok('C7 tercatat di audit_logs', exists (select 1 from public.audit_logs where table_name = 'payments' and row_id = (select r->>'order_id' from r1) and summary->>'aksi' = 'verifikasi_pembayaran_manual'));
select pg_temp.ok('C8 verifikasi kedua ditolak (bukan menunggu)', pg_temp.err(format($q$ select pg_temp.as_user('a1111111-1111-4111-8111-111111111111','aal2'); select public.admin_manual_verify(%L, 'BCA ulang lagi') $q$, (select r->>'order_id' from r1))) = 'status_bukan_menunggu');
reset role;

-- D. pesanan Midtrans tidak bisa diverifikasi manual
insert into public.payments (order_id, user_id, invitation_id, plan_id, amount, duration_days, experience, status, expires_at)
values ('NMUJIMIDTRANS01', 'a3333333-3333-4333-8333-333333333333', 'b1111111-1111-4111-8111-111111111111', 'essential', 79000, 90, '2d', 'cancelled', now() + interval '1 day');
select pg_temp.ok('D1 pesanan Midtrans ditolak', pg_temp.err($q$ select pg_temp.as_user('a1111111-1111-4111-8111-111111111111','aal2'); select public.admin_manual_verify('NMUJIMIDTRANS01', 'BCA 30/11 x') $q$) = 'bukan_pembayaran_manual');
reset role;
rollback;
