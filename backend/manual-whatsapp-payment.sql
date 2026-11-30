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

create or replace function public.payments_method_guard() returns trigger language plpgsql set search_path = public as $$
begin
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

----------------------------------------------------------------------------- 2. Pelanggan: buat pesanan manual
create or replace function public.request_manual_payment(p_invitation uuid, p_plan text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r jsonb; pm text;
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
  end if;
  return r - 'email' - 'name' - 'snap_token' - 'redirect_url' - 'cancel_order';
end $$;
revoke execute on function public.request_manual_payment(uuid, text) from public, anon;
grant execute on function public.request_manual_payment(uuid, text) to authenticated;

----------------------------------------------------------------------------- 3. Admin: verifikasi dana masuk
create or replace function public.admin_manual_verify(p_order text, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.payments; r jsonb; nt text := btrim(coalesce(p_note, ''));
begin
  if not public.has_perm('transactions.write') then raise exception 'akses_ditolak' using errcode = '42501'; end if;
  if char_length(nt) < 5 or char_length(nt) > 300 then raise exception 'catatan_wajib'; end if;
  select * into p from public.payments where order_id = p_order for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  if p.payment_method <> 'manual_whatsapp' then raise exception 'bukan_pembayaran_manual'; end if;
  if p.status <> 'pending' then raise exception 'status_bukan_menunggu'; end if;
  r := public.apply_payment(p.order_id, 'settlement', null, 'manual_whatsapp', null, p.amount::text, '200', 'system',
         jsonb_build_object('by', auth.uid(), 'method', 'manual_whatsapp', 'note', nt));
  update public.payments set note = left(coalesce(nullif(note, '') || ' | ', '') || 'manual: ' || nt, 500) where id = p.id;
  insert into public.audit_logs (actor_id, action, table_name, row_id, summary)
  values (auth.uid(), 'update', 'payments', p.order_id, jsonb_build_object('aksi', 'verifikasi_pembayaran_manual', 'nominal', p.amount, 'catatan', nt, 'hasil', r));
  return r;
end $$;
revoke execute on function public.admin_manual_verify(text, text) from public, anon;
grant execute on function public.admin_manual_verify(text, text) to authenticated;

-- Daftar pesanan manual yang menunggu verifikasi (panel admin).
create or replace function public.admin_manual_pending() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_perm('transactions.read') and not public.has_perm('transactions.write') then raise exception 'akses_ditolak' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('order_id', p.order_id, 'amount', p.amount, 'plan_id', p.plan_id, 'created_at', p.created_at,
      'expires_at', p.expires_at, 'title', i.title, 'slug', i.slug, 'email', u.email, 'name', pr.full_name, 'whatsapp', pr.whatsapp) order by p.created_at desc)
    from public.payments p join public.invitations i on i.id = p.invitation_id
    left join auth.users u on u.id = p.user_id left join public.profiles pr on pr.id = p.user_id
    where p.payment_method = 'manual_whatsapp' and p.status = 'pending'), '[]'::jsonb);
end $$;
revoke execute on function public.admin_manual_pending() from public, anon;
grant execute on function public.admin_manual_pending() to authenticated;

-- =============================================================================================
-- ROLLBACK (manual; berhenti dulu bila masih ada pesanan manual menunggu):
--   select count(*) from public.payments where payment_method = 'manual_whatsapp' and status = 'pending';   -- harus 0
--   drop function if exists public.request_manual_payment(uuid, text), public.admin_manual_verify(text, text), public.admin_manual_pending();
--   drop trigger if exists payments_method_guard on public.payments; drop function if exists public.payments_method_guard();
--   (kolom payments.payment_method boleh dibiarkan: aditif, bawaan 'midtrans')
-- =============================================================================================
