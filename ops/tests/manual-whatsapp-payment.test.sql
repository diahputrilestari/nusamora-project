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

-- A8-A12 kode unik: dikurangkan dari tagihan, harga paket dan invoice tetap
select pg_temp.ok('A8 kode unik 1-999 dan nominal transfer = harga - kode',
  (select (r->>'unique_code')::int between 1 and 999 and (r->>'transfer_amount')::bigint = 79000 - (r->>'unique_code')::int from r1));
select pg_temp.ok('A9 klik ulang mengembalikan kode yang sama (tidak berganti)', (select r->>'unique_code' = (select r->>'unique_code' from r1) and r->>'transfer_amount' = (select r->>'transfer_amount' from r1) from r2));
select pg_temp.ok('A10 harga paket dan invoice tidak berubah (79000)',
  (select amount = 79000 from public.payments where order_id = (select r->>'order_id' from r1))
  and (select i.amount = 79000 from public.invoices i join public.payments p on p.invoice_id = i.id where p.order_id = (select r->>'order_id' from r1)));
select pg_temp.as_user('a3333333-3333-4333-8333-333333333333', 'aal1');
create temp table mp1 as select public.my_manual_payment((select r->>'order_id' from r1)) as r;
reset role;
select pg_temp.ok('A12 isi my_manual_payment sesuai', (select (r->>'transfer_amount')::bigint = (select (r->>'transfer_amount')::bigint from r1) and (r->>'unique_code') = (select r->>'unique_code' from r1) from mp1));
reset role;
select pg_temp.as_user('a4444444-4444-4444-8444-444444444444', 'aal1');
create temp table mp2 as select public.my_manual_payment((select r->>'order_id' from r1)) as r;
reset role;
select pg_temp.ok('A14 pelanggan lain mendapat tidak_ditemukan', (select r->>'error' = 'tidak_ditemukan' and not (r ? 'unique_code') from mp2));
select pg_temp.ok('A15 anon tidak bisa memanggil my_manual_payment / manual_assign_unique_code', 
  pg_temp.err($q$ set role anon; select public.my_manual_payment('X') $q$) like '%permission denied%'
  and pg_temp.err($q$ set role authenticated; select public.manual_assign_unique_code('X') $q$) like '%permission denied%');
reset role;

-- B. penjaga: pesanan manual tidak bisa diberi Snap, metode terkunci
select pg_temp.ok('B1 token Snap ditolak', pg_temp.err(format($q$ update public.payments set snap_token = 'x' where order_id = %L $q$, (select r->>'order_id' from r1))) = 'pesanan_manual_tanpa_midtrans');
select pg_temp.ok('B2 metode tidak bisa dikembalikan ke midtrans', pg_temp.err(format($q$ update public.payments set payment_method = 'midtrans' where order_id = %L $q$, (select r->>'order_id' from r1))) = 'metode_pembayaran_terkunci');
select pg_temp.ok('B3 kode unik tidak bisa diubah', pg_temp.err(format($q$ update public.payments set unique_code = 5 where order_id = %L $q$, (select r->>'order_id' from r1))) = 'kode_unik_terkunci');
select pg_temp.ok('B4 kode di luar 1-999 ditolak', pg_temp.err($q$ insert into public.payments (order_id, user_id, invitation_id, plan_id, amount, duration_days, experience, status, expires_at, payment_method, unique_code)
  values ('NMUJIKODE0000', 'a3333333-3333-4333-8333-333333333333', 'b1111111-1111-4111-8111-111111111111', 'essential', 79000, 90, '2d', 'cancelled', now() + interval '1 day', 'manual_whatsapp', 1000) $q$) like '%payments_unique_code_chk%');
select pg_temp.ok('B5 pesanan Midtrans tidak boleh berkode unik', pg_temp.err($q$ insert into public.payments (order_id, user_id, invitation_id, plan_id, amount, duration_days, experience, status, expires_at, payment_method, unique_code)
  values ('NMUJIKODE0001', 'a3333333-3333-4333-8333-333333333333', 'b1111111-1111-4111-8111-111111111111', 'essential', 79000, 90, '2d', 'cancelled', now() + interval '1 day', 'midtrans', 10) $q$) like '%payments_unique_code_chk%');

-- C. verifikasi admin
select pg_temp.ok('C1 pelanggan tidak bisa memverifikasi', pg_temp.err(format($q$ select pg_temp.as_user('a3333333-3333-4333-8333-333333333333','aal1'); select public.admin_manual_verify(%L, 'transfer BCA') $q$, (select r->>'order_id' from r1))) = 'akses_ditolak');
reset role;
select pg_temp.ok('C2 admin tanpa transactions.write ditolak', pg_temp.err(format($q$ select pg_temp.as_user('a2222222-2222-4222-8222-222222222222','aal2'); select public.admin_manual_verify(%L, 'transfer BCA') $q$, (select r->>'order_id' from r1))) = 'akses_ditolak');
reset role;
select pg_temp.ok('C3 viewer boleh melihat daftar menunggu', pg_temp.err($q$ select pg_temp.as_user('a2222222-2222-4222-8222-222222222222','aal2'); select public.admin_manual_pending() $q$) = 'LOLOS');
reset role;
select pg_temp.ok('C4 catatan wajib', pg_temp.err(format($q$ select pg_temp.as_user('a1111111-1111-4111-8111-111111111111','aal2'); select public.admin_manual_verify(%L, 'ok') $q$, (select r->>'order_id' from r1))) = 'catatan_wajib');
reset role;
select pg_temp.ok('C4a pesanan berkode wajib menyertakan nominal diterima', pg_temp.err(format($q$ select pg_temp.as_user('a1111111-1111-4111-8111-111111111111','aal2'); select public.admin_manual_verify(%L, 'BCA 30/11 a.n. Uji') $q$, (select r->>'order_id' from r1))) = 'nominal_diterima_wajib');
reset role;
select pg_temp.ok('C4b nominal penuh Rp79.000 ditolak (kode unik belum dipotong)', pg_temp.err(format($q$ select pg_temp.as_user('a1111111-1111-4111-8111-111111111111','aal2'); select public.admin_manual_verify(%L, 'BCA 30/11 a.n. Uji', 79000) $q$, (select r->>'order_id' from r1))) = 'nominal_tidak_sesuai');
reset role;
select pg_temp.ok('C4c nominal selisih Rp1 ditolak', pg_temp.err(format($q$ select pg_temp.as_user('a1111111-1111-4111-8111-111111111111','aal2'); select public.admin_manual_verify(%L, 'BCA 30/11 a.n. Uji', %s) $q$, (select r->>'order_id' from r1), (select (r->>'transfer_amount')::bigint + 1 from r1))) = 'nominal_tidak_sesuai');
reset role;
select pg_temp.ok('C4d setelah ditolak pesanan masih menunggu', (select status = 'pending' from public.payments where order_id = (select r->>'order_id' from r1)));
select pg_temp.ok('C4e admin_manual_info: viewer boleh, pelanggan tidak', pg_temp.err(format($q$ select pg_temp.as_user('a2222222-2222-4222-8222-222222222222','aal2'); select public.admin_manual_info(%L) $q$, (select r->>'order_id' from r1))) = 'LOLOS'
  and pg_temp.err(format($q$ select pg_temp.as_user('a3333333-3333-4333-8333-333333333333','aal1'); select public.admin_manual_info(%L) $q$, (select r->>'order_id' from r1))) = 'akses_ditolak');
reset role;
select pg_temp.as_user('a2222222-2222-4222-8222-222222222222', 'aal2');
create temp table inf as select public.admin_manual_info((select r->>'order_id' from r1)) as r;
reset role;
select pg_temp.ok('C4f admin_manual_info memuat nominal yang harus diterima', (select r->>'payment_method' = 'manual_whatsapp' and (r->>'transfer_amount')::bigint = (select (r->>'transfer_amount')::bigint from r1) and (r->>'unique_code') = (select r->>'unique_code' from r1) from inf));
select pg_temp.as_user('a1111111-1111-4111-8111-111111111111', 'aal2');
create temp table v1 as select public.admin_manual_pending() as l, public.admin_manual_verify((select r->>'order_id' from r1), 'BCA 30/11 a.n. Uji Rp' || (select r->>'transfer_amount' from r1), (select (r->>'transfer_amount')::bigint from r1)) as r;
reset role;
select pg_temp.ok('C5a daftar menunggu memuat kode unik dan nominal transfer', (select l @> jsonb_build_array(jsonb_build_object('order_id', (select r->>'order_id' from r1), 'unique_code', (select (r->>'unique_code')::int from r1), 'transfer_amount', (select (r->>'transfer_amount')::bigint from r1))) from v1));
select pg_temp.ok('C5 daftar menunggu memuat pesanan', (select jsonb_array_length(l) >= 1 and l @> jsonb_build_array(jsonb_build_object('order_id', (select r->>'order_id' from r1))) from v1));
select pg_temp.ok('C6 lunas: payment paid, invoice lunas, undangan aktif dengan masa aktif',
  (select status = 'paid' and paid_at is not null from public.payments where order_id = (select r->>'order_id' from r1))
  and (select i.status = 'lunas' from public.invoices i join public.payments p on p.invoice_id = i.id where p.order_id = (select r->>'order_id' from r1))
  and (select status = 'aktif' and expires_at > now() + interval '89 days' and public_url = 'https://nusamora.com/uji-manual-wa' from public.invitations where id = 'b1111111-1111-4111-8111-111111111111'));
select pg_temp.ok('C7 tercatat di audit_logs', exists (select 1 from public.audit_logs where table_name = 'payments' and row_id = (select r->>'order_id' from r1) and summary->>'aksi' = 'verifikasi_pembayaran_manual'));
select pg_temp.ok('C7a audit mencatat kode unik dan nominal diterima', exists (select 1 from public.audit_logs where table_name = 'payments' and row_id = (select r->>'order_id' from r1)
  and (summary->>'kode_unik')::int = (select (r->>'unique_code')::int from r1) and (summary->>'diterima')::bigint = (select (r->>'transfer_amount')::bigint from r1) and (summary->>'nominal')::bigint = 79000));
select pg_temp.ok('C7b invoice tetap 79000 dan lunas, payment amount tetap 79000', (select i.amount = 79000 and i.status = 'lunas' from public.invoices i join public.payments p on p.invoice_id = i.id where p.order_id = (select r->>'order_id' from r1))
  and (select amount = 79000 from public.payments where order_id = (select r->>'order_id' from r1)));
select pg_temp.ok('C8 verifikasi kedua ditolak (bukan menunggu)', pg_temp.err(format($q$ select pg_temp.as_user('a1111111-1111-4111-8111-111111111111','aal2'); select public.admin_manual_verify(%L, 'BCA ulang lagi') $q$, (select r->>'order_id' from r1))) = 'status_bukan_menunggu');
reset role;

-- D. pesanan Midtrans tidak bisa diverifikasi manual
insert into public.payments (order_id, user_id, invitation_id, plan_id, amount, duration_days, experience, status, expires_at)
values ('NMUJIMIDTRANS01', 'a3333333-3333-4333-8333-333333333333', 'b1111111-1111-4111-8111-111111111111', 'essential', 79000, 90, '2d', 'cancelled', now() + interval '1 day');
select pg_temp.ok('D1 pesanan Midtrans ditolak', pg_temp.err($q$ select pg_temp.as_user('a1111111-1111-4111-8111-111111111111','aal2'); select public.admin_manual_verify('NMUJIMIDTRANS01', 'BCA 30/11 x') $q$) = 'bukan_pembayaran_manual');
reset role;

-- E. pesanan lama tanpa kode (dibuat sebelum fitur kode unik) tetap bisa diverifikasi dengan nominal penuh; klien lama (2 argumen) berfungsi
insert into public.invitations (id, user_id, title, slug, status, package_type, template_id, category)
values ('b2222222-2222-4222-8222-222222222222', 'a4444444-4444-4444-8444-444444444444', 'Uji Lama', 'uji-manual-lama', 'draft', 'essential', 'jawa-tengah-2d', 'wedding');
insert into public.payments (order_id, user_id, invitation_id, plan_id, amount, duration_days, experience, status, expires_at, payment_method)
values ('NMUJILAMA0001', 'a4444444-4444-4444-8444-444444444444', 'b2222222-2222-4222-8222-222222222222', 'essential', 79000, 90, '2d', 'pending', now() + interval '1 day', 'manual_whatsapp');
select pg_temp.ok('E1 pesanan lama tanpa kode: nominal selain penuh ditolak', pg_temp.err($q$ select pg_temp.as_user('a1111111-1111-4111-8111-111111111111','aal2'); select public.admin_manual_verify('NMUJILAMA0001', 'BCA 30/11 a.n. Lama', 78877) $q$) = 'nominal_tidak_sesuai');
reset role;
select pg_temp.ok('E2 pesanan lama: klien lama (tanpa nominal) berfungsi', pg_temp.err($q$ select pg_temp.as_user('a1111111-1111-4111-8111-111111111111','aal2'); select public.admin_manual_verify('NMUJILAMA0001', 'BCA 30/11 a.n. Lama Rp79.000') $q$) = 'LOLOS');
reset role;
select pg_temp.ok('E3 pesanan lama lunas', (select status = 'paid' from public.payments where order_id = 'NMUJILAMA0001'));
select pg_temp.ok('E4 hanya satu fungsi admin_manual_verify (tanpa kandidat ganda)', (select count(*) = 1 from pg_proc where proname = 'admin_manual_verify' and pronamespace = 'public'::regnamespace));

-- H. rekening di pengaturan + unggah bukti + "Sudah bayar" (bukti wajib, perpanjang 48 jam)
grant select, insert, update, delete on storage.objects to authenticated;   -- seperti hak bawaan Supabase; dibatalkan oleh rollback
insert into public.invitations (id, user_id, title, slug, status, package_type, template_id, category)
values ('b5555555-5555-4555-8555-555555555555', 'a3333333-3333-4333-8333-333333333333', 'Uji Bukti', 'uji-bukti', 'draft', 'essential', 'jawa-tengah-2d', 'wedding');
select pg_temp.as_user('a3333333-3333-4333-8333-333333333333', 'aal1');
create temp table h1 as select public.request_manual_payment('b5555555-5555-4555-8555-555555555555', 'essential') as r;
reset role;
create temp table hv as select r->>'order_id' as o, 'a3333333-3333-4333-8333-333333333333/' || (r->>'order_id') || '/' as pre from h1;
grant select on hv to public; grant select on r1 to public;
select pg_temp.ok('H0 pesanan baru dibuat dan belum diklaim', (select (r->>'ok')::boolean from h1) and (select claimed_at is null and proof_path is null from public.payments where order_id = (select o from hv)));
-- rekening belum diisi
select pg_temp.as_user('a3333333-3333-4333-8333-333333333333', 'aal1');
create temp table h2 as select public.my_manual_payment((select o from hv)) as r;
reset role;
select pg_temp.ok('H1 rekening belum diisi admin: account null (tombol WhatsApp jadi cadangan di UI)', (select r->'account' = 'null'::jsonb or not (r ? 'account') from h2));
select pg_temp.ok('H2 pelanggan tidak bisa membaca tabel rekening langsung', pg_temp.err($q$ select pg_temp.as_user('a3333333-3333-4333-8333-333333333333','aal1'); select * from public.manual_payment_account $q$) like '%permission denied%');
reset role;
select pg_temp.ok('H3 admin tanpa izin tulis tidak bisa mengisi rekening', pg_temp.err($q$ select pg_temp.as_user('a2222222-2222-4222-8222-222222222222','aal2'); select public.admin_payment_account_set('BCA','1234567890','Nusa Mora') $q$) = 'akses_ditolak');
reset role;
select pg_temp.ok('H4 pelanggan tidak bisa mengisi / membaca rekening lewat fungsi admin', pg_temp.err($q$ select pg_temp.as_user('a3333333-3333-4333-8333-333333333333','aal1'); select public.admin_payment_account_set('BCA','1234567890','Nusa Mora') $q$) = 'akses_ditolak'
  and pg_temp.err($q$ select pg_temp.as_user('a3333333-3333-4333-8333-333333333333','aal1'); select public.admin_payment_account_get() $q$) = 'akses_ditolak');
reset role;
select pg_temp.ok('H5 validasi rekening (bank kosong, nomor huruf, atas nama kosong)', pg_temp.err($q$ select pg_temp.as_user('a1111111-1111-4111-8111-111111111111','aal2'); select public.admin_payment_account_set('', '1234567890', 'Nusa Mora') $q$) = 'bank_tidak_valid'
  and pg_temp.err($q$ select pg_temp.as_user('a1111111-1111-4111-8111-111111111111','aal2'); select public.admin_payment_account_set('BCA', '12AB34', 'Nusa Mora') $q$) = 'nomor_rekening_tidak_valid'
  and pg_temp.err($q$ select pg_temp.as_user('a1111111-1111-4111-8111-111111111111','aal2'); select public.admin_payment_account_set('BCA', '1234567890', ' ') $q$) = 'atas_nama_tidak_valid');
reset role;
select pg_temp.as_user('a1111111-1111-4111-8111-111111111111', 'aal2');
select public.admin_payment_account_set('BCA', '1234 5678 90', 'Nusa Mora Digital', 'Transfer sesuai nominal');
create temp table h3 as select public.admin_payment_account_get() as r;
reset role;
select pg_temp.ok('H6 admin mengisi rekening dan membacanya kembali', (select r->>'bank_name' = 'BCA' and r->>'account_number' = '1234 5678 90' and r->>'account_holder' = 'Nusa Mora Digital' from h3));
select pg_temp.ok('H7 audit perubahan rekening tidak memuat nomor lengkap', exists (select 1 from public.audit_logs where table_name = 'manual_payment_account' and summary->>'nomor_akhir' = '7890' and summary::text not like '%1234%'));
select pg_temp.as_user('a3333333-3333-4333-8333-333333333333', 'aal1');
create temp table h4 as select public.my_manual_payment((select o from hv)) as r;
reset role;
select pg_temp.ok('H8 pelanggan pemilik pesanan melihat rekening + nominal transfer', (select r->'account'->>'bank' = 'BCA' and r->'account'->>'number' = '1234 5678 90' and r->'account'->>'holder' = 'Nusa Mora Digital' and (r->>'transfer_amount')::bigint = 79000 - (r->>'unique_code')::int and (r->>'has_proof')::boolean = false from h4));

-- unggah bukti (kebijakan storage)
select pg_temp.as_user('a3333333-3333-4333-8333-333333333333', 'aal1');
insert into storage.objects (bucket_id, name, owner) values ('payment-proofs', (select pre from hv) || 'b1.jpg', 'a3333333-3333-4333-8333-333333333333');
reset role;
select pg_temp.ok('H9 unggah bukti untuk pesanan sendiri diizinkan', (select count(*) = 1 from storage.objects where bucket_id = 'payment-proofs' and name = (select pre from hv) || 'b1.jpg'));
select pg_temp.ok('H10 unggah ke folder orang lain ditolak', pg_temp.err(format($q$ select pg_temp.as_user('a3333333-3333-4333-8333-333333333333','aal1'); insert into storage.objects (bucket_id, name, owner) values ('payment-proofs', %L, 'a3333333-3333-4333-8333-333333333333') $q$, 'a4444444-4444-4444-8444-444444444444/' || (select o from hv) || '/x.jpg')) <> 'LOLOS');
reset role;
select pg_temp.ok('H11 unggah untuk pesanan yang bukan milik sendiri/tidak ada ditolak', pg_temp.err($q$ select pg_temp.as_user('a3333333-3333-4333-8333-333333333333','aal1'); insert into storage.objects (bucket_id, name, owner) values ('payment-proofs', 'a3333333-3333-4333-8333-333333333333/NMTIDAKADA/x.jpg', 'a3333333-3333-4333-8333-333333333333') $q$) <> 'LOLOS');
reset role;
select pg_temp.ok('H12 unggah tanpa nama berkas / subfolder bersarang ditolak', pg_temp.err(format($q$ select pg_temp.as_user('a3333333-3333-4333-8333-333333333333','aal1'); insert into storage.objects (bucket_id, name, owner) values ('payment-proofs', %L, 'a3333333-3333-4333-8333-333333333333') $q$, 'a3333333-3333-4333-8333-333333333333/' || (select o from hv))) <> 'LOLOS'
  and pg_temp.err(format($q$ select pg_temp.as_user('a3333333-3333-4333-8333-333333333333','aal1'); insert into storage.objects (bucket_id, name, owner) values ('payment-proofs', %L, 'a3333333-3333-4333-8333-333333333333') $q$, (select pre from hv) || 'a/b.jpg')) <> 'LOLOS');
reset role;
select pg_temp.ok('H13 bucket bukti privat, maks 2 MB, hanya gambar', (select not public and file_size_limit = 2097152 and allowed_mime_types @> array['image/jpeg'] and not (allowed_mime_types @> array['application/pdf']) from storage.buckets where id = 'payment-proofs'));

-- klaim "Sudah bayar"
select pg_temp.ok('H14 klaim tanpa bukti ditolak (bukti wajib)', (select (public.claim_manual_payment((select o from hv), '')) ->> 'error' = 'bukti_wajib' from (select pg_temp.as_user('a3333333-3333-4333-8333-333333333333','aal1')) z));
reset role;
select pg_temp.as_user('a3333333-3333-4333-8333-333333333333', 'aal1');
create temp table h5 as select public.claim_manual_payment((select o from hv), (select pre from hv) || 'belum-ada.jpg') as r, public.claim_manual_payment((select o from hv), 'a4444444-4444-4444-8444-444444444444/' || (select o from hv) || '/x.jpg') as r2;
reset role;
select pg_temp.ok('H15 bukti yang belum terunggah / milik orang lain ditolak', (select r->>'error' = 'bukti_belum_terunggah' and r2->>'error' = 'bukti_tidak_valid' from h5));
select pg_temp.ok('H16 belum ada klaim yang tercatat setelah penolakan', (select claimed_at is null and proof_path is null from public.payments where order_id = (select o from hv)));
select pg_temp.as_user('a3333333-3333-4333-8333-333333333333', 'aal1');
create temp table h6 as select public.claim_manual_payment((select o from hv), (select pre from hv) || 'b1.jpg') as r;
reset role;
select pg_temp.ok('H17 klaim dengan bukti berhasil', (select (r->>'ok')::boolean and r->>'claimed_at' is not null from h6));
select pg_temp.ok('H18 status TETAP pending (bukan lunas), invoice belum lunas, undangan belum aktif',
  (select status = 'pending' and claimed_at is not null and proof_path = (select pre from hv) || 'b1.jpg' from public.payments where order_id = (select o from hv))
  and (select i.status <> 'lunas' from public.invoices i join public.payments p on p.invoice_id = i.id where p.order_id = (select o from hv))
  and (select status <> 'aktif' from public.invitations where id = 'b5555555-5555-4555-8555-555555555555'));
select pg_temp.ok('H19 batas bayar diperpanjang menjadi ~48 jam sejak klaim', (select expires_at > now() + interval '47 hours 50 minutes' and expires_at <= now() + interval '48 hours 1 minute' from public.payments where order_id = (select o from hv)));
select pg_temp.ok('H20 klaim tercatat di audit_logs', exists (select 1 from public.audit_logs where table_name = 'payments' and row_id = (select o from hv) and summary->>'aksi' = 'klaim_sudah_bayar'));
-- klaim ulang (ganti bukti): tidak memperpanjang lagi
update public.payments set expires_at = now() + interval '30 hours' where order_id = (select o from hv);
select pg_temp.as_user('a3333333-3333-4333-8333-333333333333', 'aal1');
insert into storage.objects (bucket_id, name, owner) values ('payment-proofs', (select pre from hv) || 'b2.jpg', 'a3333333-3333-4333-8333-333333333333');
create temp table h7 as select public.claim_manual_payment((select o from hv), (select pre from hv) || 'b2.jpg') as r;
reset role;
select pg_temp.ok('H21 klaim ulang mengganti bukti dan mengembalikan bukti lama, tanpa perpanjangan kedua', (select (r->>'ok')::boolean and r->>'old_proof' = (select pre from hv) || 'b1.jpg' from h7)
  and (select proof_path = (select pre from hv) || 'b2.jpg' and expires_at < now() + interval '31 hours' from public.payments where order_id = (select o from hv)));
select pg_temp.as_user('a3333333-3333-4333-8333-333333333333', 'aal1');
delete from storage.objects where name = (select pre from hv) || 'b2.jpg';   -- bukti yang dipakai klaim: tidak terhapus (kebijakan)
reset role;
select pg_temp.ok('H22 bukti yang dipakai klaim tidak bisa dihapus pelanggan', (select count(*) = 1 from storage.objects where name = (select pre from hv) || 'b2.jpg'));
select pg_temp.as_user('a3333333-3333-4333-8333-333333333333', 'aal1');
delete from storage.objects where name = (select pre from hv) || 'b1.jpg';
reset role;
select pg_temp.ok('H23 bukti lama (tidak lagi dipakai) terhapus', (select count(*) = 0 from storage.objects where name = (select pre from hv) || 'b1.jpg'));
-- siapa yang boleh melihat bukti
select pg_temp.as_user('a4444444-4444-4444-8444-444444444444', 'aal1'); create temp table h8 as select count(*) c from storage.objects where bucket_id = 'payment-proofs'; reset role;
select pg_temp.as_user('a2222222-2222-4222-8222-222222222222', 'aal2'); create temp table h9 as select count(*) c from storage.objects where bucket_id = 'payment-proofs'; reset role;
select pg_temp.as_user('a3333333-3333-4333-8333-333333333333', 'aal1'); create temp table h10 as select count(*) c from storage.objects where bucket_id = 'payment-proofs'; reset role;
select pg_temp.ok('H24 bukti hanya terlihat pemilik dan admin berizin (pelanggan lain 0)', (select c = 0 from h8) and (select c >= 1 from h9) and (select c >= 1 from h10));
-- klaim pada pesanan yang tidak boleh
select pg_temp.ok('H25 klaim pesanan non-pending (sudah lunas) ditolak', (select (public.claim_manual_payment((select r->>'order_id' from r1), (select pre from hv) || 'b2.jpg') ->> 'error') = 'status_bukan_menunggu' from (select pg_temp.as_user('a3333333-3333-4333-8333-333333333333','aal1')) z));
reset role;
select pg_temp.ok('H26 klaim pesanan Midtrans / pesanan orang lain = tidak_ditemukan', (select (public.claim_manual_payment('NMUJIMIDTRANS01', 'x/y/z') ->> 'error') = 'tidak_ditemukan' from (select pg_temp.as_user('a3333333-3333-4333-8333-333333333333','aal1')) z)
  and (select (public.claim_manual_payment((select o from hv), 'x/y/z') ->> 'error') = 'tidak_ditemukan' from (select pg_temp.as_user('a4444444-4444-4444-8444-444444444444','aal1')) z));
reset role;
select pg_temp.ok('H27 anon tidak bisa klaim', pg_temp.err($q$ set role anon; select public.claim_manual_payment('X', 'Y') $q$) like '%permission denied%');
reset role;
-- kedaluwarsa sebelum klaim
insert into public.invitations (id, user_id, title, slug, status, package_type, template_id, category) values ('b6666666-6666-4666-8666-666666666666', 'a3333333-3333-4333-8333-333333333333', 'Uji Exp', 'uji-exp', 'draft', 'essential', 'jawa-tengah-2d', 'wedding');
insert into public.payments (order_id, user_id, invitation_id, plan_id, amount, duration_days, experience, status, expires_at, payment_method)
values ('NMUJIEXP0001', 'a3333333-3333-4333-8333-333333333333', 'b6666666-6666-4666-8666-666666666666', 'essential', 79000, 90, '2d', 'pending', now() - interval '1 hour', 'manual_whatsapp');
insert into storage.objects (bucket_id, name, owner) values ('payment-proofs', 'a3333333-3333-4333-8333-333333333333/NMUJIEXP0001/b.jpg', 'a3333333-3333-4333-8333-333333333333');
select pg_temp.ok('H28 pesanan sudah lewat batas bayar tidak bisa diklaim (kedaluwarsa)', (select (public.claim_manual_payment('NMUJIEXP0001', 'a3333333-3333-4333-8333-333333333333/NMUJIEXP0001/b.jpg') ->> 'error') = 'status_bukan_menunggu' from (select pg_temp.as_user('a3333333-3333-4333-8333-333333333333','aal1')) z));
reset role;
select pg_temp.ok('H29 pesanan itu tercatat expired dan tidak mendapat klaim', (select status = 'expired' and claimed_at is null from public.payments where order_id = 'NMUJIEXP0001'));
-- antrean admin
select pg_temp.as_user('a1111111-1111-4111-8111-111111111111', 'aal2');
create temp table h11 as select public.admin_manual_pending() as l, public.admin_manual_info((select o from hv)) as i;
reset role;
select pg_temp.ok('H30 antrean admin memuat pesanan yang diklaim lengkap dengan invoice, bukti, waktu klaim', (select (select e from jsonb_array_elements(l) e where e->>'order_id' = (select o from hv)) ->> 'has_proof' = 'true'
  and (select e from jsonb_array_elements(l) e where e->>'order_id' = (select o from hv)) ->> 'claimed_at' is not null and (select e from jsonb_array_elements(l) e where e->>'order_id' = (select o from hv)) ->> 'invoice_id' is not null from h11));
select pg_temp.ok('H31 admin_manual_info memuat jalur bukti dan waktu klaim', (select i->>'proof_path' = (select pre from hv) || 'b2.jpg' and i->>'claimed_at' is not null from h11));
-- verifikasi setelah klaim: lunas, rekening tidak lagi ditampilkan
select pg_temp.as_user('a1111111-1111-4111-8111-111111111111', 'aal2');
select public.admin_manual_verify((select o from hv), 'BCA 1/12 a.n. Uji Bukti Rp' || (select r->>'transfer_amount' from h1), (select (r->>'transfer_amount')::bigint from h1));
reset role;
select pg_temp.as_user('a3333333-3333-4333-8333-333333333333', 'aal1'); create temp table h12 as select public.my_manual_payment((select o from hv)) as r; reset role;
select pg_temp.ok('H32 setelah lunas: rekening tidak lagi ditampilkan ke pelanggan', (select r->'account' = 'null'::jsonb or not (r ? 'account') from h12) and (select status = 'paid' from public.payments where order_id = (select o from hv)));

-- F. keunikan nominal transfer antar pesanan menunggu
insert into public.invitations (id, user_id, title, slug, status, package_type, template_id, category)
select gen_random_uuid(), 'a4444444-4444-4444-8444-444444444444', 'Uji K' || n, 'uji-kode-' || n, 'draft', 'essential', 'jawa-tengah-2d', 'wedding' from generate_series(1, 60) n;
insert into public.payments (order_id, user_id, invitation_id, plan_id, amount, duration_days, experience, status, expires_at, payment_method)
select 'NMUJIK' || lpad(row_number() over ()::text, 4, '0'), 'a4444444-4444-4444-8444-444444444444', id, 'essential', 79000, 90, '2d', 'pending', now() + interval '1 day', 'manual_whatsapp'
from public.invitations where slug like 'uji-kode-%';
select count(public.manual_assign_unique_code(order_id)) from public.payments where order_id like 'NMUJIK%';
select pg_temp.ok('F1 60 pesanan menunggu: semua berkode dan nominal transfer tidak ada yang sama',
  (select count(*) = 60 and count(distinct amount - unique_code) = 60 and min(unique_code) >= 1 and max(unique_code) <= 999 from public.payments where order_id like 'NMUJIK%'));
insert into public.invitations (id, user_id, title, slug, status, package_type, template_id, category) values ('b4444444-4444-4444-8444-444444444444', 'a4444444-4444-4444-8444-444444444444', 'Uji Dup', 'uji-dup', 'draft', 'essential', 'jawa-tengah-2d', 'wedding');
select pg_temp.ok('F2 indeks unik menolak pesanan menunggu dengan nominal transfer yang sama', pg_temp.err($q$ insert into public.payments (order_id, user_id, invitation_id, plan_id, amount, duration_days, experience, status, expires_at, payment_method, unique_code)
  select 'NMUJIDUP0001', 'a4444444-4444-4444-8444-444444444444', 'b4444444-4444-4444-8444-444444444444', 'essential', amount, 90, '2d', 'pending', now() + interval '1 day', 'manual_whatsapp', unique_code
  from public.payments where order_id = 'NMUJIK0001' $q$) like '%payments_manual_transfer_amount_uq%');
update public.payments set status = 'cancelled' where order_id = 'NMUJIK0001';
select pg_temp.ok('F3 pesanan yang tidak lagi menunggu melepas kodenya', pg_temp.err($q$ insert into public.payments (order_id, user_id, invitation_id, plan_id, amount, duration_days, experience, status, expires_at, payment_method, unique_code)
  select 'NMUJIDUP0001', 'a4444444-4444-4444-8444-444444444444', 'b4444444-4444-4444-8444-444444444444', 'essential', amount, 90, '2d', 'pending', now() + interval '1 day', 'manual_whatsapp', unique_code
  from public.payments where order_id = 'NMUJIK0001' $q$) = 'LOLOS');
insert into public.invitations (id, user_id, title, slug, status, package_type, template_id, category) values ('b3333333-3333-4333-8333-333333333333', 'a4444444-4444-4444-8444-444444444444', 'Uji Murah', 'uji-murah', 'draft', 'essential', 'jawa-tengah-2d', 'wedding');
insert into public.payments (order_id, user_id, invitation_id, plan_id, amount, duration_days, experience, status, expires_at, payment_method)
values ('NMUJIMURAH01', 'a4444444-4444-4444-8444-444444444444', 'b3333333-3333-4333-8333-333333333333', 'essential', 5000, 90, '2d', 'pending', now() + interval '1 day', 'manual_whatsapp');
select pg_temp.ok('F4 tagihan Rp5.000 tidak diberi kode', (select public.manual_assign_unique_code('NMUJIMURAH01') is null) and (select unique_code is null from public.payments where order_id = 'NMUJIMURAH01'));

-- G. kode habis: seluruh 999 kode untuk nominal Rp50.000 terpakai -> galat jelas, bukan nominal ganda
insert into public.invitations (id, user_id, title, slug, status, package_type, template_id, category)
select gen_random_uuid(), 'a4444444-4444-4444-8444-444444444444', 'Uji H' || n, 'uji-habis-' || n, 'draft', 'essential', 'jawa-tengah-2d', 'wedding' from generate_series(1, 1000) n;
insert into public.payments (order_id, user_id, invitation_id, plan_id, amount, duration_days, experience, status, expires_at, payment_method, unique_code)
select 'NMUJIH' || lpad(rn::text, 4, '0'), 'a4444444-4444-4444-8444-444444444444', id, 'essential', 50000, 90, '2d', 'pending', now() + interval '1 day', 'manual_whatsapp', case when rn <= 999 then rn end
from (select id, row_number() over (order by slug) as rn from public.invitations where slug like 'uji-habis-%') q;
select pg_temp.ok('G1 semua kode terpakai: alokasi gagal dengan kode_unik_habis', pg_temp.err($q$ select public.manual_assign_unique_code('NMUJIH1000') $q$) = 'kode_unik_habis');
select pg_temp.ok('G2 pesanan yang gagal tetap tanpa kode (tidak ada nominal ganda)', (select unique_code is null from public.payments where order_id = 'NMUJIH1000'));
rollback;
