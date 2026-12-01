-- Laporan & Analytics: pembayaran manual (transfer bank/WhatsApp) yang sudah lunas harus masuk laporan.
-- Penyebab: payments_real/invoices_real membuang semua invoice bertanda is_sandbox, dan is_sandbox bernilai true selama
-- app_settings.payment_live_since belum diisi (Midtrans produksi belum aktif). Pembayaran manual memang uang sungguhan
-- (diverifikasi admin atas mutasi rekening), jadi tidak boleh dianggap sandbox. Midtrans sandbox tetap tersaring.
-- ADITIF dan aman diulang (create or replace view; kolom tidak berubah). Rollback: jalankan ulang definisi view di sandbox-separation.sql.

create or replace view public.payments_real with (security_invoker = true) as
  select p.* from public.payments p
   where p.payment_method = 'manual_whatsapp'
      or not exists (select 1 from public.invoices i where i.id = p.invoice_id and i.is_sandbox);

create or replace view public.invoices_real with (security_invoker = true) as
  select i.* from public.invoices i
   where not i.is_sandbox
      or exists (select 1 from public.payments p where p.invoice_id = i.id and p.payment_method = 'manual_whatsapp');

revoke all on public.invoices_real, public.payments_real from anon, authenticated;
