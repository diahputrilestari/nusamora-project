# NusaMora — status peluncuran production & rencana deploy (30 Nov 2026)

Branch production Next: **`rebuild/app`** (memuat seluruh `landing-page` + rebuild). Situs vanilla `landing-page` tetap cadangan sampai Next lulus smoke test di domain production.

Pendekatan: fitur yang sudah selesai dan teruji di vanilla **tidak dibangun ulang**. Next menyajikannya (mesin undangan 2D/3D, venue live, panel admin, editor 3D lanjutan) dengan satu sesi login bersama (cookie `@supabase/ssr` ↔ `NM_CONFIG.AUTH_STORAGE` di `/assets/config.js` yang dibuat dari env build).

## 1. Fitur selesai (CI `next-ci` hijau di commit `4ab40b3e`: unit 58, e2e 101)

| Prioritas | Fitur | Implementasi |
|---|---|---|
| P0 | Dashboard pelanggan | Next: undangan, transaksi, tautan ubah/pratinjau/tamu/bayar |
| P0 | Editor Essential 2D | Next (React): simpan otomatis, desain, teks, foto, kelengkapan |
| P0 | Editor Signature/Luxe | Bagian umum di React; pengaturan 3D (scene, kamera, avatar, venue) di editor vanilla `/editor-3d?id=` (wajib login, RLS) |
| P0 | 14 template 3D | Build generated `assets-signature/invite/*` disajikan apa adanya (tidak diedit) |
| P0 | Pratinjau draft | `/preview?id=` (cek pemilik di server), 2D dan 3D |
| P0 | Undangan publik | `/<slug>` mesin 2D 88 tema, 404 sungguhan, nonce CSP, RSVP/ucapan `guest-submit` |
| P0 | Manajemen tamu | `/dashboard/tamu?id=`: tautan pribadi, WhatsApp, terkirim/dibuka, RSVP gabungan + CSV aman, ucapan |
| P0 | Pengaturan akun | `/dashboard/akun`: profil, ganti sandi |
| P0 | Upload/media | Editor: WebP 1600 px ke Storage `<uid>/<undangan>/…` |
| P0 | Panel admin | Panel vanilla (CI `admin*`) di `/admin`, server: tanpa sesi → login, bukan admin → 404; izin + MFA aal2 di database |
| P0 | Auth | Login/registrasi/lupa/atur sandi dari browser (batas per-IP = IP pengguna), Turnstile siap, sandi ≥ 10 |
| P1 | Paket/harga, checkout Midtrans, status pembayaran | Next; status selalu dari DB; redirect hanya ke domain Midtrans |
| P1 | Artikel/SEO | Next: daftar + detail, sitemap, robots, canonical/hreflang |

## 2. Belum ada di Next (tidak memblokir peluncuran)

| Fitur | Keterangan |
|---|---|
| Tiket bantuan pelanggan (P1) | Ada di dashboard vanilla (`support_*`); belum di dashboard Next. Sementara: kontak WhatsApp. ±0,5 hari. |
| Notifikasi email/WhatsApp (P1) | Tidak diubah: tetap lewat Edge Function/trigger yang ada. Belum diaudit ulang di sesi ini. |
| Invoice PDF, artikel tersimpan, afiliasi, notifikasi dashboard | Ada di vanilla; port menyusul. |
| Port React panel admin & editor 3D | Opsional pasca-peluncuran (versi vanilla sudah teruji). |

## 3. Pemblokir production yang nyata (butuh pemilik)

1. **Aplikasi Node.js Hostinger**: Node 22, branch `rebuild/app`, root `next`, **repo utuh** (prebuild menyalin `../assets` dll.), env di bawah, **jangan isi `HOSTNAME`**.
2. **Supabase production**: backup dulu, lalu jalankan SQL yang sudah lulus staging (`payment-go-live.sql`, `reserved-slugs.sql`, `security-batch-a.sql`) setelah cek tabrakan slug (komentar di `reserved-slugs.sql`).
3. **Supabase Auth → URL Configuration**: Site URL `https://<domain>`; Redirect URLs tambahkan `https://<domain>/api/auth/callback` (wajib untuk konfirmasi email & lupa sandi).
4. **Smoke test** Next di domain sementara Hostinger (bagian 5) sebelum domain dipindah.

## 4. Risiko yang diterima untuk peluncuran

- Plan Supabase **Free** (keputusan pemilik): tanpa lockout per akun, tanpa cek sandi bocor, jeda setelah 7 hari tidak aktif, tanpa backup harian. Kompensasi: Turnstile, batas per-IP dengan IP pengguna, sandi ≥ 10, MFA admin, backup manual/terjadwal.
- Halaman vanilla (build 3D, live, admin, editor 3D) memakai CSP dengan `'unsafe-inline'` untuk skrip (sama dengan situs vanilla saat ini); aplikasi Next tetap nonce + `strict-dynamic`.
- CSP mulai `report-only`; `enforce` setelah laporan bersih.
- Jembatan sesi admin/editor 3D diuji e2e untuk login dan penyajian; alur penuh dengan akun admin sungguhan diverifikasi saat smoke test.
- Turnstile production baru dinyalakan setelah situs vanilla berhenti melayani login (login vanilla tidak punya widget).

## 5. Rencana deploy

1. hPanel → Websites → Add website → **Node.js App** (domain sementara `*.hostingersite.com`), GitHub `diahputrilestari/nusamora-project`, branch `rebuild/app`, root `next`, Node 22, build `npm run build`.
2. Env (build + runtime): `APP_ENV=production`, `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` (project production, publishable key), `NEXT_PUBLIC_SITE_URL=https://<domain>`, `CSP_MODE=report-only`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` **kosong dulu**. Tidak ada service_role, tidak ada Midtrans Server Key di Hostinger.
3. Tambahkan domain sementara ke Redirect URLs Supabase Auth dan ke `ALLOWED_ORIGINS` Edge Function (hapus setelah pindah domain).
4. Smoke test di domain sementara (akun pelanggan uji milik pemilik, **tanpa transaksi uang**): beranda, paket, template, artikel; daftar → email konfirmasi → login; buat undangan → editor → foto → pratinjau 2D; undangan Signature → pratinjau 3D → `/editor-3d`; `/dashboard/tamu` tambah tamu → buka tautan pribadi; `/dashboard/akun`; `/admin` dengan akun admin (MFA); undangan aktif yang sudah ada `/<slug>` tampil; checkout sampai halaman Midtrans **lalu batalkan**.
5. Pindahkan domain `nusamora.com` ke aplikasi Node.js (hPanel). Situs vanilla tetap tersimpan sebagai cadangan; **rollback** = kembalikan domain ke situs vanilla.
6. Setelah 24–48 jam stabil: Turnstile production (site key di env + rebuild, secret di Supabase Dashboard, keduanya bersamaan), `CSP_MODE=enforce`, aktivasi Midtrans production sesuai prosedur `payment_live_since`.

## 6. Perkiraan sisa pekerjaan

- Tindakan pemilik (bagian 3 + 5): ±2–4 jam.
- Kode yang masih bisa saya kerjakan tanpa akses pemilik: tiket bantuan di dashboard Next (±0,5 hari), audit notifikasi (±0,5 hari).
- Port React panel admin/editor 3D: opsional, mingguan, pasca-peluncuran.
