-- =============================================================================================
-- NusaMora — Pembayaran manual via WhatsApp (SEMENTARA, selama review bisnis Midtrans / payment gateway lain).
-- Aditif dan idempoten. Jalankan SETELAH payment-schema.sql, admin-plans.sql (prepare_checkout), admin-roles.sql
-- (has_perm), security-schema.sql (rl_hit).
--
-- Alur:
--   1. Pelanggan menekan "Pesan & bayar via WhatsApp" -> request_manual_payment(): pesanan dibuat oleh
--      prepare_checkout yang SAMA dengan Midtrans (harga dari server, kelengkapan data, satu pesanan aktif per
--      undangan, batas 24 jam), ditandai payment_method = 'manual_whatsapp'.
--   2. Pelanggan menghubungi WhatsApp resmi; instruksi transfer diberikan admin di chat. WhatsApp HANYA saluran kontak.
--   3. Admin (izin transactions.write + MFA bila diwajibkan, lewat has_perm) memverifikasi dana masuk lalu menjalankan
--      admin_manual_verify(order, catatan) -> apply_payment(..., 'settlement', nominal = nominal pesanan) yang SAMA
--      dengan webhook Midtrans: invoice lunas, undangan aktif, masa aktif berjalan. Tercatat di audit_logs.
--   4. Batal: tombol batal yang ada (Edge Function midtrans-checkout action=cancel) -> apply_payment('cancel').
-- Penjaga: pesanan manual tidak bisa diberi token/URL Snap; metode pembayaran tidak bisa diubah setelah dibuat.
-- KODE UNIK (2026-12-01): tiap pesanan manual baru mendapat kode 1-999 yang DIKURANGKAN dari tagihan, sehingga nominal
--   transfer (amount - unique_code) berbeda antar pesanan yang menunggu dan mudah dicocokkan di mutasi rekening.
--   payments.amount (harga paket, dasar invoice/laporan) TIDAK berubah; apply_payment tidak diubah. Admin wajib mengisi
--   nominal yang benar-benar diterima, dan server menolak bila tidak sama persis dengan amount - unique_code.
--   Pesanan lama tanpa kode (unique_code null) tetap diverifikasi dengan nominal penuh.
-- ALUR REKENING + BUKTI (2026-12-01): halaman /pembayaran menampilkan rekening (diisi admin lewat admin_payment_account_set, disimpan di
--   manual_payment_account, TIDAK di kode) dan nominal transfer. Pembeli mengunggah bukti (WAJIB, bucket privat payment-proofs) lalu menekan
--   "Sudah bayar" -> claim_manual_payment: mencatat claimed_at + proof_path dan memperpanjang batas bayar menjadi 48 jam sejak klaim pertama.
--   Klaim TIDAK mengubah status lunas; lunas tetap hanya lewat admin_manual_verify setelah dana terlihat di mutasi bank.
-- Rollback: lihat bagian bawah.
-- =============================================================================================

do $$ begin
  if to_regprocedure('public.prepare_checkout(uuid,uuid,text)') is null then raise exception 'jalankan admin-plans.sql dulu (prepare_checkout)'; end if;
  if to_regprocedure('public.apply_payment(text,text,text,text,text,text,text,text,jsonb)') is null then raise exception 'jalankan payment-schema.sql dulu (apply_payment)'; end if;
  if to_regprocedure('public.has_perm(text)') is null then raise exception 'jalankan admin-roles.sql dulu (has_perm)'; end if;
  if to_regprocedure('public.rl_hit(text,integer,integer,text)') is null then raise exception 'jalankan security-schema.sql dulu (rl_hit)'; end if;
end $$;

----------------------------------------------------------------------------- 1. Kolom metode pembayaran
alter table public.payments add column if not exists payment_method text not null default 'midtrans';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'payments_payment_method_chk') then
    alter table public.payments add constraint payments_payment_method_chk check (payment_method in ('midtrans', 'manual_whatsapp'));
  end if;
end $$;

-- kode unik (1-999) hanya untuk pesanan manual; nominal transfer = amount - unique_code harus unik di antara pesanan manual yang menunggu
alter table public.payments add column if not exists unique_code integer;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'payments_unique_code_chk') then
    alter table public.payments add constraint payments_unique_code_chk
      check (unique_code is null or (unique_code between 1 and 999 and payment_method = 'manual_whatsapp'));
  end if;
end $$;
create unique index if not exists payments_manual_transfer_amount_uq on public.payments ((amount - unique_code))
  where payment_method = 'manual_whatsapp' and status = 'pending' and unique_code is not null;

create or replace function public.payments_method_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.unique_code is not null and new.unique_code is distinct from old.unique_code then
    raise exception 'kode_unik_terkunci';
  end if;
  if tg_op = 'UPDATE' and new.payment_method is distinct from old.payment_method
     and not (old.payment_method = 'midtrans' and new.payment_method = 'manual_whatsapp' and old.snap_token is null and old.redirect_url is null and old.status = 'pending') then
    raise exception 'metode_pembayaran_terkunci';
  end if;
  if new.payment_method = 'manual_whatsapp' and (new.snap_token is not null or new.redirect_url is not null) then
    raise exception 'pesanan_manual_tanpa_midtrans';
  end if;
  return new;
end $$;
drop trigger if exists payments_method_guard on public.payments;
create trigger payments_method_guard before insert or update on public.payments for each row execute function public.payments_method_guard();

-- Rekening tujuan: satu baris, tanpa akses langsung dari klien (RLS tanpa kebijakan + hak dicabut); dibaca lewat fungsi.
create table if not exists public.manual_payment_account (
  id boolean primary key default true check (id),
  bank_name text not null default '', account_number text not null default '', account_holder text not null default '', note text not null default '',
  updated_at timestamptz not null default now(), updated_by uuid);
alter table public.manual_payment_account enable row level security;
revoke all on public.manual_payment_account from public, anon, authenticated;
insert into public.manual_payment_account (id) values (true) on conflict do nothing;


----------------------------------------------------------------------------- 2. Pelanggan: buat pesanan manual
-- Kode unik: dibagikan acak 1-999 untuk pesanan yang baru ditandai manual (harga paket >= Rp10.000). Indeks unik parsial
-- menjamin tidak ada dua pesanan menunggu dengan nominal transfer sama; bentrok diulang (maks. 40 kali).
create or replace function public.manual_assign_unique_code(p_order text) returns integer
language plpgsql security definer set search_path = public as $$
declare amt bigint; c integer; n integer := 0;
begin
  select amount into amt from public.payments
   where order_id = p_order and payment_method = 'manual_whatsapp' and status = 'pending' and unique_code is null for update;
  if not found or amt < 10000 then return null; end if;
  loop
    n := n + 1; c := 1 + floor(random() * 999)::integer;
    begin
      update public.payments set unique_code = c, updated_at = now() where order_id = p_order;
      return c;
    exception when unique_violation then
      if n >= 40 then raise exception 'kode_unik_habis'; end if;
    end;
  end loop;
end $$;
revoke execute on function public.manual_assign_unique_code(text) from public, anon, authenticated;

create or replace function public.request_manual_payment(p_invitation uuid, p_plan text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r jsonb; pm text; uc integer; amt bigint; flipped integer;
begin
  if uid is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  perform public.rl_hit('manual-pay-' || uid::text, 20, 3600);
  r := public.prepare_checkout(uid, p_invitation, p_plan);
  if coalesce((r ->> 'ok')::boolean, false) then
    select payment_method into pm from public.payments where order_id = r ->> 'order_id' and user_id = uid;
    if pm = 'midtrans' and (r ->> 'snap_token' is not null or r ->> 'redirect_url' is not null) then
      -- pesanan Midtrans lama yang masih berjalan untuk paket yang sama: tidak dicampur
      return jsonb_build_object('ok', false, 'error', 'pembayaran_midtrans_berjalan', 'order_id', r ->> 'order_id');
    end if;
    update public.payments set payment_method = 'manual_whatsapp', updated_at = now() where order_id = r ->> 'order_id' and user_id = uid and payment_method = 'midtrans';
    get diagnostics flipped = row_count;
    if flipped > 0 then perform public.manual_assign_unique_code(r ->> 'order_id'); end if;   -- pesanan manual lama (dipakai ulang) tidak diubah
    select unique_code, amount into uc, amt from public.payments where order_id = r ->> 'order_id' and user_id = uid;
    r := r || jsonb_build_object('unique_code', uc, 'transfer_amount', amt - coalesce(uc, 0));
  end if;
  return r - 'email' - 'name' - 'snap_token' - 'redirect_url' - 'cancel_order';
end $$;
revoke execute on function public.request_manual_payment(uuid, text) from public, anon;
grant execute on function public.request_manual_payment(uuid, text) to authenticated;

-- Pelanggan: nominal transfer pesanannya sendiri (halaman /pembayaran). Fungsi baru; my_payment tidak diubah.
create or replace function public.my_manual_payment(p_order text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); p public.payments; a public.manual_payment_account; acc jsonb;
begin
  if uid is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  select * into p from public.payments where order_id = p_order and user_id = uid;
  if not found or p.payment_method <> 'manual_whatsapp' then return jsonb_build_object('error', 'tidak_ditemukan'); end if;
  -- rekening hanya untuk pesanan yang masih menunggu, dan hanya bila sudah lengkap diisi admin
  if p.status = 'pending' then
    select * into a from public.manual_payment_account where id;
    if a.bank_name <> '' and a.account_number <> '' and a.account_holder <> '' then
      acc := jsonb_build_object('bank', a.bank_name, 'number', a.account_number, 'holder', a.account_holder, 'note', a.note);
    end if;
  end if;
  return jsonb_build_object('order_id', p.order_id, 'amount', p.amount, 'unique_code', p.unique_code, 'transfer_amount', p.amount - coalesce(p.unique_code, 0),
    'claimed_at', p.claimed_at, 'has_proof', p.proof_path is not null, 'expires_at', p.expires_at, 'account', acc);
end $$;
revoke execute on function public.my_manual_payment(text) from public, anon;
grant execute on function public.my_manual_payment(text) to authenticated;

----------------------------------------------------------------------------- 3. Admin: verifikasi dana masuk
-- Tanda tangan berubah (tambah p_received): fungsi lama (text,text) dihapus agar PostgREST tidak melihat dua kandidat.
-- Berkas ini dijalankan --single-transaction, jadi drop + create atomik. Klien lama (2 argumen) tetap berfungsi
-- untuk pesanan tanpa kode unik; pesanan berkode wajib menyertakan p_received.
drop function if exists public.admin_manual_verify(text, text);
create or replace function public.admin_manual_verify(p_order text, p_note text, p_received bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.payments; r jsonb; nt text := btrim(coalesce(p_note, '')); expect bigint;
begin
  if not public.has_perm('transactions.write') then raise exception 'akses_ditolak' using errcode = '42501'; end if;
  if char_length(nt) < 5 or char_length(nt) > 300 then raise exception 'catatan_wajib'; end if;
  select * into p from public.payments where order_id = p_order for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  if p.payment_method <> 'manual_whatsapp' then raise exception 'bukan_pembayaran_manual'; end if;
  if p.status <> 'pending' then raise exception 'status_bukan_menunggu'; end if;
  expect := p.amount - coalesce(p.unique_code, 0);
  if p.unique_code is not null and p_received is null then raise exception 'nominal_diterima_wajib'; end if;
  if p_received is not null and p_received <> expect then raise exception 'nominal_tidak_sesuai'; end if;
  r := public.apply_payment(p.order_id, 'settlement', null, 'manual_whatsapp', null, p.amount::text, '200', 'system',
         jsonb_build_object('by', auth.uid(), 'method', 'manual_whatsapp', 'note', nt, 'unique_code', p.unique_code, 'received', p_received));
  update public.payments set note = left(coalesce(nullif(note, '') || ' | ', '') || 'manual: ' || nt, 500) where id = p.id;
  insert into public.audit_logs (actor_id, action, table_name, row_id, summary)
  values (auth.uid(), 'update', 'payments', p.order_id, jsonb_build_object('aksi', 'verifikasi_pembayaran_manual', 'nominal', p.amount, 'kode_unik', p.unique_code,
            'diterima', coalesce(p_received, p.amount), 'catatan', nt, 'hasil', r));
  return r;
end $$;
revoke execute on function public.admin_manual_verify(text, text, bigint) from public, anon;
grant execute on function public.admin_manual_verify(text, text, bigint) to authenticated;

-- Admin: nominal yang seharusnya masuk untuk satu pesanan (formulir verifikasi). Fungsi baru; admin_transaction_detail tidak diubah.
create or replace function public.admin_manual_info(p_order text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p public.payments;
begin
  if not public.has_perm('transactions.read') and not public.has_perm('transactions.write') then raise exception 'akses_ditolak' using errcode = '42501'; end if;
  select * into p from public.payments where order_id = p_order;
  if not found then raise exception 'tidak_ditemukan'; end if;
  return jsonb_build_object('order_id', p.order_id, 'payment_method', p.payment_method, 'status', p.status, 'amount', p.amount,
    'unique_code', p.unique_code, 'transfer_amount', p.amount - coalesce(p.unique_code, 0), 'claimed_at', p.claimed_at, 'proof_path', p.proof_path, 'expires_at', p.expires_at);
end $$;
revoke execute on function public.admin_manual_info(text) from public, anon;
grant execute on function public.admin_manual_info(text) to authenticated;

-- Daftar pesanan manual yang menunggu verifikasi (panel admin).
create or replace function public.admin_manual_pending() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_perm('transactions.read') and not public.has_perm('transactions.write') then raise exception 'akses_ditolak' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('order_id', p.order_id, 'invoice_id', p.invoice_id, 'amount', p.amount, 'unique_code', p.unique_code, 'transfer_amount', p.amount - coalesce(p.unique_code, 0), 'claimed_at', p.claimed_at, 'has_proof', p.proof_path is not null, 'plan_id', p.plan_id, 'created_at', p.created_at,
      'expires_at', p.expires_at, 'title', i.title, 'slug', i.slug, 'email', u.email, 'name', pr.full_name, 'whatsapp', pr.whatsapp) order by (p.claimed_at is null), p.claimed_at desc, p.created_at desc)
    from public.payments p join public.invitations i on i.id = p.invitation_id
    left join auth.users u on u.id = p.user_id left join public.profiles pr on pr.id = p.user_id
    where p.payment_method = 'manual_whatsapp' and p.status = 'pending'), '[]'::jsonb);
end $$;
revoke execute on function public.admin_manual_pending() from public, anon;
grant execute on function public.admin_manual_pending() to authenticated;

----------------------------------------------------------------------------- 4. Rekening tujuan (diisi admin) + klaim "Sudah bayar" + bukti
alter table public.payments add column if not exists claimed_at timestamptz;
alter table public.payments add column if not exists proof_path text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'payments_proof_chk') then
    alter table public.payments add constraint payments_proof_chk
      check (proof_path is null or (payment_method = 'manual_whatsapp' and claimed_at is not null and char_length(proof_path) <= 200));
  end if;
end $$;

-- Bucket PRIVAT bukti transfer: payment-proofs/<user_id>/<order_id>/<berkas>. Bukti berisi nama/nomor rekening orang: tidak pernah publik.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 2097152, allowed_mime_types = array['image/png','image/jpeg','image/webp'];
drop policy if exists "bukti baca sendiri" on storage.objects;
create policy "bukti baca sendiri" on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists "bukti baca admin" on storage.objects;
create policy "bukti baca admin" on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and public.has_perm('transactions.read'));
drop policy if exists "bukti unggah sendiri" on storage.objects;
create policy "bukti unggah sendiri" on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-proofs' and split_part(name, '/', 1) = auth.uid()::text and split_part(name, '/', 2) <> '' and split_part(name, '/', 3) <> '' and split_part(name, '/', 4) = ''
    and exists (select 1 from public.payments p where p.order_id = split_part(name, '/', 2) and p.user_id = auth.uid() and p.payment_method = 'manual_whatsapp' and p.status = 'pending'));
drop policy if exists "bukti hapus sendiri" on storage.objects;   -- hanya berkas yang belum dipakai sebagai bukti klaim (pembersihan unggahan gagal / bukti lama)
create policy "bukti hapus sendiri" on storage.objects for delete to authenticated
  using (bucket_id = 'payment-proofs' and split_part(name, '/', 1) = auth.uid()::text and not exists (select 1 from public.payments p where p.proof_path = storage.objects.name));

-- Pelanggan menekan "Sudah bayar": bukti WAJIB. Klaim pertama memperpanjang batas bayar menjadi 48 jam; klaim ulang hanya mengganti bukti
-- (tidak memperpanjang lagi). Status TIDAK berubah menjadi lunas.
create or replace function public.claim_manual_payment(p_order text, p_proof text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); p public.payments; old text;
begin
  if uid is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  perform public.rl_hit('manual-claim-' || uid::text, 20, 3600);
  perform public.expire_stale_payments(uid);
  select * into p from public.payments where order_id = p_order and user_id = uid for update;
  if not found or p.payment_method <> 'manual_whatsapp' then return jsonb_build_object('ok', false, 'error', 'tidak_ditemukan'); end if;
  if p.status <> 'pending' then return jsonb_build_object('ok', false, 'error', 'status_bukan_menunggu', 'status', p.status); end if;
  if coalesce(p_proof, '') = '' then return jsonb_build_object('ok', false, 'error', 'bukti_wajib'); end if;
  if split_part(p_proof, '/', 1) <> uid::text or split_part(p_proof, '/', 2) <> p.order_id or split_part(p_proof, '/', 3) = '' or split_part(p_proof, '/', 4) <> '' or char_length(p_proof) > 200 then
    return jsonb_build_object('ok', false, 'error', 'bukti_tidak_valid');
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = p_proof) then return jsonb_build_object('ok', false, 'error', 'bukti_belum_terunggah'); end if;
  old := p.proof_path;
  update public.payments set proof_path = p_proof, claimed_at = coalesce(claimed_at, now()),
         expires_at = case when claimed_at is null then greatest(expires_at, now() + interval '48 hours') else expires_at end, updated_at = now()
   where id = p.id returning * into p;
  insert into public.audit_logs (actor_id, action, table_name, row_id, summary)
  values (uid, 'update', 'payments', p.order_id, jsonb_build_object('aksi', 'klaim_sudah_bayar', 'nominal_transfer', p.amount - coalesce(p.unique_code, 0), 'bukti', true, 'bukti_diganti', old is not null));
  return jsonb_build_object('ok', true, 'order_id', p.order_id, 'claimed_at', p.claimed_at, 'expires_at', p.expires_at, 'old_proof', case when old is distinct from p_proof then old end);
end $$;
revoke execute on function public.claim_manual_payment(text, text) from public, anon;
grant execute on function public.claim_manual_payment(text, text) to authenticated;

-- Admin: rekening tujuan (baca: izin baca transaksi; ubah: izin tulis transaksi + MFA via has_perm; tercatat di audit_logs tanpa nomor lengkap)
create or replace function public.admin_payment_account_get() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a public.manual_payment_account;
begin
  if not public.has_perm('transactions.read') and not public.has_perm('transactions.write') then raise exception 'akses_ditolak' using errcode = '42501'; end if;
  select * into a from public.manual_payment_account where id;
  return jsonb_build_object('bank_name', a.bank_name, 'account_number', a.account_number, 'account_holder', a.account_holder, 'note', a.note, 'updated_at', a.updated_at);
end $$;
revoke execute on function public.admin_payment_account_get() from public, anon;
grant execute on function public.admin_payment_account_get() to authenticated;

create or replace function public.admin_payment_account_set(p_bank text, p_number text, p_holder text, p_note text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare b text := btrim(coalesce(p_bank, '')); n text := btrim(coalesce(p_number, '')); h text := btrim(coalesce(p_holder, '')); t text := btrim(coalesce(p_note, ''));
begin
  if not public.has_perm('transactions.write') then raise exception 'akses_ditolak' using errcode = '42501'; end if;
  if char_length(b) < 2 or char_length(b) > 40 then raise exception 'bank_tidak_valid'; end if;
  if n !~ '^[0-9][0-9 .-]{3,28}[0-9]$' then raise exception 'nomor_rekening_tidak_valid'; end if;
  if char_length(h) < 2 or char_length(h) > 80 then raise exception 'atas_nama_tidak_valid'; end if;
  if char_length(t) > 200 then raise exception 'catatan_terlalu_panjang'; end if;
  update public.manual_payment_account set bank_name = b, account_number = n, account_holder = h, note = t, updated_at = now(), updated_by = auth.uid() where id;
  insert into public.audit_logs (actor_id, action, table_name, row_id, summary)
  values (auth.uid(), 'update', 'manual_payment_account', 'rekening', jsonb_build_object('aksi', 'ubah_rekening_pembayaran', 'bank', b, 'atas_nama', h, 'nomor_akhir', right(regexp_replace(n, '[^0-9]', '', 'g'), 4)));
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.admin_payment_account_set(text, text, text, text) from public, anon;
grant execute on function public.admin_payment_account_set(text, text, text, text) to authenticated;

-- =============================================================================================
-- ROLLBACK (manual; berhenti dulu bila masih ada pesanan manual menunggu):
--   select count(*) from public.payments where payment_method = 'manual_whatsapp' and status = 'pending';   -- harus 0
--   drop function if exists public.request_manual_payment(uuid, text), public.admin_manual_verify(text, text), public.admin_manual_verify(text, text, bigint), public.admin_manual_pending(),
--     public.admin_manual_info(text), public.my_manual_payment(text), public.manual_assign_unique_code(text);
--   drop index if exists public.payments_manual_transfer_amount_uq;
--   drop function if exists public.claim_manual_payment(text, text), public.admin_payment_account_get(), public.admin_payment_account_set(text, text, text, text);
--   drop policy if exists "bukti baca sendiri" on storage.objects; drop policy if exists "bukti baca admin" on storage.objects;
--   drop policy if exists "bukti unggah sendiri" on storage.objects; drop policy if exists "bukti hapus sendiri" on storage.objects;
--   (bucket payment-proofs dan tabel manual_payment_account berisi data: kosongkan/hapus lewat dashboard Supabase hanya bila sudah dicadangkan)
--   drop trigger if exists payments_method_guard on public.payments; drop function if exists public.payments_method_guard();
--   (kolom payments.payment_method dan payments.unique_code boleh dibiarkan: aditif)
-- =============================================================================================
