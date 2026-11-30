# Pembayaran manual via WhatsApp (sementara)

Dipakai selama review bisnis Midtrans / payment gateway lain. Pesanan dan harga tetap dibuat server; WhatsApp hanya saluran kontak.

| Bagian | Isi |
|---|---|
| SQL | `backend/manual-whatsapp-payment.sql` (aditif, idempoten, rollback di akhir berkas). Uji: `ops/tests/manual-whatsapp-payment.test.sql` (46 kasus, CI `security-batch-a`). |
| Aktifkan | Env build Hostinger `NEXT_PUBLIC_PAYMENT_WHATSAPP=62xxxxxxxxxx` (nomor resmi) → tombol checkout berubah menjadi "Pesan & bayar via WhatsApp". Kosongkan + build ulang untuk kembali ke Midtrans. |
| Pelanggan | Editor → Checkout → `request_manual_payment` (memakai `prepare_checkout` yang sama: harga server, kelengkapan data, satu pesanan aktif, batas 24 jam) → tombol WhatsApp berisi no. pesanan, undangan, paket, tagihan, nominal transfer → `/pembayaran?order_id=` menampilkan status + nominal transfer + tombol WhatsApp + batalkan. |
| Admin | Panel admin → Transaksi → detail invoice → **Verifikasi pembayaran manual (WhatsApp)** → isi **nominal yang diterima di mutasi** + catatan wajib (bank, tanggal, nama pengirim) → `admin_manual_verify`: izin `transactions.write` (+ MFA via `has_perm`), hanya pesanan `manual_whatsapp` berstatus menunggu, nominal harus sama persis dengan yang seharusnya masuk, lalu `apply_payment('settlement', harga paket)` yang sama dengan webhook Midtrans → invoice lunas, undangan aktif. Tercatat di `audit_logs` (termasuk kode unik dan nominal diterima). |
| Penjaga | `payments.payment_method` ('midtrans' / 'manual_whatsapp'); pemicu menolak token/URL Snap untuk pesanan manual dan mengunci metode. |
| Aturan operasional | Tandai lunas HANYA setelah dana terlihat di mutasi rekening dan nominal sama persis. Bukti transfer boleh dilampirkan pelanggan, tetapi bukan dasar verifikasi. Pesanan kedaluwarsa setelah 24 jam; pelanggan membuat pesanan baru. |

## Kode unik (2026-12-01)

Tiap pesanan manual **baru** mendapat kode acak 1–999 yang **dikurangkan** dari tagihan: paket Rp79.000 + kode 123 → pelanggan transfer **Rp78.877**. Nominal ini berbeda antar pesanan yang menunggu, jadi mudah dikenali di mutasi rekening tanpa bergantung pada bukti transfer.

- **Yang tidak berubah:** `payments.amount` dan invoice tetap Rp79.000 (dasar laporan pendapatan); `apply_payment`, `prepare_checkout`, `my_payment`, `admin_transaction_detail`, dan Edge Function Midtrans tidak disentuh.
- **Selisih kode** (≤ Rp999 per pesanan) adalah potongan harga: uang yang masuk ke rekening lebih kecil dari pendapatan di laporan sebesar kode itu. Dicatat di `audit_logs` (`kode_unik`, `diterima`).
- **Keunikan:** indeks unik parsial `payments_manual_transfer_amount_uq` pada `(amount - unique_code)` untuk pesanan manual berstatus menunggu. Bentrok diulang hingga 40 kali; bila kode habis, galat `kode_unik_habis`. Kode terlepas begitu pesanan lunas/batal/kedaluwarsa.
- **Tidak diberi kode:** tagihan di bawah Rp10.000; pesanan manual yang sudah ada sebelum fitur ini (tetap diverifikasi dengan nominal penuh); pesanan yang dipakai ulang (klik ulang) mempertahankan kodenya.
- **Verifikasi admin:** `admin_manual_verify(order, catatan, p_received)`. Pesanan berkode **wajib** `p_received = amount - unique_code` (galat `nominal_diterima_wajib` / `nominal_tidak_sesuai`). Pesanan tanpa kode: `p_received` boleh kosong (klien lama) atau harus sama dengan harga penuh. Kode tidak bisa diubah setelah dibuat (`kode_unik_terkunci`).
- **Fungsi baru:** `my_manual_payment(order)` (pelanggan, pesanan sendiri), `admin_manual_info(order)` (admin, izin baca/tulis transaksi), `manual_assign_unique_code(order)` (internal, tanpa hak eksekusi untuk klien).

### Urutan penerapan di production
1. **Push dulu, deploy situs** (Hostinger otomatis dari `rebuild/app`). UI baru berfungsi dengan database lama: tanpa fungsi baru, checkout tampil seperti biasa dan form admin memakai alur lama.
2. **Lalu jalankan migrasi**: GitHub Actions `production`, phase `migrate` (backup + review lingkungan; berkas dijalankan `--single-transaction`, jadi penggantian `admin_manual_verify` atomik).
3. Pesanan yang dibuat **sebelum** migrasi tidak berkode: verifikasi dengan nominal penuh seperti biasa.
4. Rollback: bagian bawah `backend/manual-whatsapp-payment.sql` (berhenti dulu bila masih ada pesanan manual menunggu).

### Catatan wajib
Pesanan baru dengan kode hanya bisa diverifikasi lewat UI admin versi baru (`admin.js?v=18`) atau RPC dengan `p_received`. Bila UI lama masih ter-cache di browser admin, muat ulang paksa.

## Rekening bank, bukti transfer, dan "Saya sudah bayar" (perpanjangan 48 jam)

Alur: **Lanjut ke pembayaran** di checkout -> halaman `/pembayaran?order_id=...` menampilkan bank, nomor rekening (tombol salin), atas nama, dan **nominal transfer** (tagihan dikurangi kode unik). Pembeli **wajib** mengunggah bukti (gambar, dikecilkan di browser maksimal 1600 px, JPEG, maksimal 2 MB) lalu menekan **Saya sudah bayar**.

- Klaim pertama memperpanjang batas bayar menjadi 48 jam (`greatest(expires_at, now()+48 jam)`); klaim berikutnya (ganti bukti) tidak memperpanjang lagi.
- Klaim **tidak pernah** menandai lunas. Hanya admin (`admin_manual_verify`) setelah dana terlihat di mutasi bank.
- Rekening disimpan di tabel `manual_payment_account` (satu baris, tanpa akses langsung klien) dan diisi lewat Admin -> Transaksi -> **Verifikasi manual** -> Isi rekening. Tidak ada rekening di kode. Bila kosong, pembeli melihat tampilan WhatsApp lama.
- Bukti disimpan di bucket privat `payment-proofs` (path `<uid>/<order_id>/<berkas>`); admin melihatnya lewat URL bertanda tangan 5 menit di detail invoice.
- Antrean admin: tab **Verifikasi manual** (yang sudah menekan "Sudah bayar" di atas).
- Pesanan yang sudah diklaim tidak menampilkan tombol batalkan di UI (server masih mengizinkan pembatalan).
- Tidak ada notifikasi email/WhatsApp otomatis ke admin; pantau tab antrean.

Urutan deploy: push UI dulu (cadangan WhatsApp otomatis bila fungsi belum ada), lalu jalankan migrasi production (`manual-whatsapp-payment.sql`, idempotent), lalu isi rekening.
Rollback: lihat komentar rollback di akhir file SQL; bucket dan objek bukti tidak dihapus otomatis.
