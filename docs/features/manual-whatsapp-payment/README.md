# Pembayaran manual via WhatsApp (sementara)

Dipakai selama review bisnis Midtrans / payment gateway lain. Pesanan dan harga tetap dibuat server; WhatsApp hanya saluran kontak.

| Bagian | Isi |
|---|---|
| SQL | `backend/manual-whatsapp-payment.sql` (aditif, idempoten, rollback di akhir berkas). Uji: `ops/tests/manual-whatsapp-payment.test.sql` (18 kasus, CI `security-batch-a`). |
| Aktifkan | Env build Hostinger `NEXT_PUBLIC_PAYMENT_WHATSAPP=62xxxxxxxxxx` (nomor resmi) → tombol checkout berubah menjadi "Pesan & bayar via WhatsApp". Kosongkan + build ulang untuk kembali ke Midtrans. |
| Pelanggan | Editor → Checkout → `request_manual_payment` (memakai `prepare_checkout` yang sama: harga server, kelengkapan data, satu pesanan aktif, batas 24 jam) → tombol WhatsApp berisi no. pesanan, undangan, paket, total → `/pembayaran?order_id=` menampilkan status + tombol WhatsApp + batalkan. |
| Admin | Panel admin → Transaksi → detail invoice → **Verifikasi pembayaran manual (WhatsApp)** → catatan wajib (bank, tanggal, nama pengirim, nominal) → `admin_manual_verify`: izin `transactions.write` (+ MFA via `has_perm`), hanya pesanan `manual_whatsapp` berstatus menunggu, lalu `apply_payment('settlement', nominal pesanan)` yang sama dengan webhook Midtrans → invoice lunas, undangan aktif. Tercatat di `audit_logs`. |
| Penjaga | `payments.payment_method` ('midtrans' / 'manual_whatsapp'); pemicu menolak token/URL Snap untuk pesanan manual dan mengunci metode. |
| Aturan operasional | Tandai lunas HANYA setelah dana terlihat di mutasi rekening dan nominal sama persis. Jangan menerima bukti transfer sebagai pengganti cek mutasi. Pesanan kedaluwarsa setelah 24 jam; pelanggan membuat pesanan baru. |
