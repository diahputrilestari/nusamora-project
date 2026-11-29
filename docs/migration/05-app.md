# Rebuild aplikasi (React 19 + Next.js 15): status migrasi dan gerbang go-live

Branch: `rebuild/app` (dibuat dari `rebuild/foundation`, membawa Security Batch A A1–A7).
Status per 29 Nov 2026. Bukti: CI `next-ci` (unit + build + e2e Playwright) dan `security-batch-a` (SQL nyata di Postgres 16, SRI di Chromium, 14 template Signature) hijau di commit terakhir branch ini.

## 1. Rute final

| Internal (folder `src/app/[locale]`) | Indonesia (tanpa awalan) | English | Akses |
|---|---|---|---|
| `/` | `/` | `/en` | publik |
| `/login`, `/register` | `/login`, `/register` | `/en/login`, `/en/register` | publik; pengguna masuk dialihkan ke dashboard |
| `/dashboard` | `/dashboard` | `/en/dashboard` | `requireUser` di halaman + layout |
| `/admin` | `/admin` | `/en/admin` | `requireAdmin` (izin + MFA aal2) di halaman |
| `/pricing` | `/paket` | `/en/pricing` | publik |
| `/templates` | `/template` | `/en/templates` | publik |
| `/articles`, `/articles/[slug]` | `/artikel`, `/artikel/<slug>` | `/en/article`, `/en/article/<slug>` | publik |
| `/create` | `/buat` | `/en/create` | `requireUser` |
| `/editor` | `/editor?id=<uuid>` | `/en/editor?id=<uuid>` | `requireUser` + kepemilikan (RLS + `user_id`) |
| `/payment` | `/pembayaran?order_id=` | `/en/payment?order_id=` | `requireUser`; status dari `my_payment` |
| `/[slug]` | `/<slug>` | `/en/<slug>` | undangan publik |

- `/pembayaran` sengaja bahasa Indonesia: URL "finish" Midtrans ditetapkan oleh Edge Function `midtrans-checkout`.
- Nama tercadang (tidak pernah dianggap slug undangan, 404): semua bentuk di atas + nama lama situs vanilla (`masuk`, `daftar`, `akun`, `lupa-password`, `atur-password`, `pembayaran`, `admin-keamanan`, `cari-teman`, `konten`, `bantuan`, `tutorial`, `info`, `portofolio`, `syarat-ketentuan`, `kebijakan-privasi`, `live`, `undangan`) + nama sistem (`assets`, `api`, `robots`, `sitemap`, …). Sumber tunggal: `RESERVED_SEGMENTS` di `next/src/lib/routing/routes.ts`; DB diselaraskan oleh `backend/reserved-slugs.sql` (tes unit memastikan keduanya sama).
- Path bahasa lain di bawah `/en` (mis. `/en/paket`) dialihkan next-intl ke path yang benar.
- SEO: metadata + canonical + hreflang per halaman, `sitemap.xml` (halaman statis + artikel per bahasa), `robots.txt` (blok `/api`, dashboard, admin, login, register), JSON-LD Organization, FAQPage, Article, BreadcrumbList. Halaman yang tidak ada mengembalikan HTTP 404 sungguhan (tanpa `loading.tsx` di grup marketing/dashboard agar tidak menjadi soft-404).

## 2. Fitur yang sudah dimigrasikan (dengan uji)

| Area | Fitur | Bukti uji |
|---|---|---|
| Marketing | Beranda (hero, langkah, galeri template, paket, FAQ), harga (Rupiah, harga coret saat diskon), galeri template (filter paket di server, thumbnail hanya dari Storage proyek), artikel daftar + detail (markdown aman dirender sebagai React, tautan `javascript:` dibuang, `<script>` tampil sebagai teks) | `e2e/marketing.spec.ts`, `tests/unit/markdown.test.ts` |
| Auth | Registrasi (validasi server, persetujuan wajib, respons generik), login (pesan generik, batas laju 429), logout, callback | `e2e/marketing.spec.ts`, `e2e/routing-auth.spec.ts` |
| Pelanggan | Dashboard (undangan, transaksi, tautan ubah/bayar) | `e2e/editor.spec.ts` |
| Pelanggan | Buat undangan: cek link lokal + `slug_available`, kategori, tema, `create_invitation`, saran saat link dipakai | `e2e/create.spec.ts`, `tests/unit/slug.test.ts` |
| Pelanggan | Editor: simpan otomatis `save_invitation` (debounce, retry manual), bagian umum semua paket, desain + teks Essential 2D, foto sampul/galeri ke Storage (WebP 1600 px, path `<uid>/<undangan>/…`, hapus foto), kelengkapan, kunci saat menunggu pembayaran, Signature/Luxe mempertahankan pengaturan 3D tersimpan | `e2e/editor.spec.ts`, `tests/unit/content.test.ts` |
| Pembayaran | Checkout lewat Edge Function `midtrans-checkout` (simpan dulu, lalu redirect HANYA ke `app(.sandbox).midtrans.com`), halaman status (dari DB, bukan parameter URL), cek status (`midtrans-sync`), batalkan | `e2e/editor.spec.ts`, `tests/unit/content.test.ts` |
| Undangan publik | `/<slug>` dan `/en/<slug>` dirender **mesin undangan 2D vanilla** (88 tema, `assets/invite/core`) sebagai dokumen HTML dari route handler: skrip bernonce tanpa `unsafe-inline`, HTTP 404 sungguhan, `og:title`/`og:image` aman (A3); RSVP/ucapan lewat Edge Function `guest-submit`; paket Signature diarahkan ke 14 build 3D, Luxe `?t=` ke venue live | `e2e/undangan.spec.ts`, `e2e/routing-auth.spec.ts` |
| Pratinjau draft | `/preview?id=` (login + kepemilikan di server), bingkai `/assets/invite/frame.html`; draft dibaca di browser dengan sesi pemilik (RLS) lewat jembatan sesi cookie, Signature membuka build 3D tema; tautan Pratinjau di editor; ukuran ponsel/desktop | `e2e/undangan.spec.ts` |
| Aset vanilla | `prebuild` (`scripts/sync-legacy-assets.mjs`) menyalin `assets/`, `assets-signature/`, `live/` ke `public/` (±505 MB); `public/assets/config.js` **dibuat dari env build** (bukan URL production tertanam) + jembatan sesi `@supabase/ssr` → mesin vanilla; folder build 3D/live dirutekan middleware (garis miring wajib), CSP khusus halaman vanilla | `tests/unit/legacy-static.test.ts`, `e2e/undangan.spec.ts` |

## 3. Belum dimigrasikan (dan alasannya)

Tetap berjalan di situs vanilla (`landing-page`) sampai dimigrasikan; **situs vanilla belum boleh dimatikan**.

| Fitur | Alasan |
|---|---|
| Admin (overview, pengguna, undangan, template, paket/harga, diskon, pembayaran, transaksi, media, analitik, pengaturan, audit log, notifikasi, peran, afiliasi, live) | ±600 KB JS vanilla (`assets/admin*.js`) dengan banyak RPC; perlu dimigrasikan modul per modul dengan uji izin + MFA tiap modul. Halaman `/admin` Next saat ini hanya penjaga akses. |
| Editor bagian khusus Signature (scene, kamera, animasi, sinematik, love story, avatar mempelai) dan Luxe (venue, area, avatar, live) | Bergantung pada kemampuan template 3D dan opsi avatar; editor React menyimpan nilai lama tanpa mengubahnya. |
| Manajemen tamu (link pribadi, RSVP, ucapan), pengaturan akun, lupa/atur kata sandi, invoice PDF, konten bantuan/tutorial/portofolio, Cari Teman | Belum dikerjakan pada sesi ini. |

## 4. Database

| Berkas | Isi | Sifat | Rollback |
|---|---|---|---|
| `backend/payment-go-live.sql` | `payment_live_since` masuk whitelist `app_settings`; hanya super admin dengan MFA (aal2) atau peran `postgres`/`supabase_admin` yang bisa mengubah/menghapus; nilai harus ISO, tidak > 1 jam ke depan; `admin_payment_go_live()`, `admin_payment_live_status()` | aditif, idempoten | lihat komentar di berkas (kembalikan fungsi dari `admin-settings.sql`, drop trigger hapus) |
| `backend/reserved-slugs.sql` | `slug_available` mencadangkan semua rute final | mengganti satu fungsi; slug yang sudah ada tidak diubah | jalankan ulang `slug_available` dari `invitation-schema.sql` |

Uji: `ops/tests/payment-go-live.test.sql` (15 kasus, satu transaksi + ROLLBACK), regresi laporan admin (`admin-plans`, `admin-transactions`, `admin-dashboard`), cek slug tercadang — semuanya di CI `security-batch-a`.

## 5. Gerbang go-live dan tindakan pemilik

| # | Gerbang | Status | Tindakan pemilik |
|---|---|---|---|
| G1 | CI hijau (unit, build, e2e, SQL, SRI) | ✅ | — |
| G2 | SQL + uji di Supabase **staging** | ✅ staging #46 (29 Nov 2026, commit `b81709ac`): rantai SQL diterapkan ulang (113 tabel), `payment-go-live` + `security-batch-a` lulus dalam ROLLBACK, `payment_live_since` belum diset, invoice sandbox 5 / live 0, slug bertabrakan dengan rute 0 | Fase staging lain (`verify`, `captcha`, `csp`, `guest`, `guestapi`, `content`, `midtrans-pay`) belum dijalankan ulang untuk `rebuild/app`. |
| G3 | Aplikasi Next di Hostinger **staging** terhubung ke Supabase staging | ⛔ butuh akses hPanel | Ikuti `02-hostinger-deployment.md`: Node 22, `APP_ENV=staging`, URL + anon key staging, `SUPABASE_PRODUCTION_REF`, `NEXT_PUBLIC_SITE_URL`, **jangan isi `HOSTNAME`**. Tambahkan URL staging ke `ALLOWED_ORIGINS` fungsi staging. |
| G4 | Alur uji di staging | ⏳ **PARTIAL**. Fase `verify` staging #49 (commit `af3f59d7`): MFA 51/51, backup/restore 25/25, batas Auth 3/3, tetapi **lockout per akun tidak teruji dan tidak ada** (hook hanya Team/Enterprise). Audit kesiapan Auth production (30 Nov): `docs/security/AUTH-PRODUCTION-READINESS.md` — temuan pemblokir: login Server Action memakai IP server untuk batas per-IP (satu penyerang bisa memblokir login semua pengguna), form belum mengirim token CAPTCHA, CSP belum mengizinkan Turnstile. Fase staging lain belum dijalankan ulang. | Plan production: **Free** (keputusan pemilik 30 Nov; tanpa lockout per akun, tanpa cek sandi bocor, proyek dijeda bila 7 hari tidak aktif, tanpa backup harian bawaan). Keputusan upgrade ditunda; setujui perbaikan kode bagian 4 dokumen itu. **Jangan menyalakan CAPTCHA production sebelum perbaikan lulus di staging.** |
| G5 | Semua fitur dimigrasikan | ⛔ lihat bagian 3 | — |
| G6 | Backup production + rencana rollback | ⛔ butuh akses Supabase production | Dashboard Supabase > Database > Backups (atau `pg_dump`) sebelum SQL apa pun. |
| G7 | SQL production (`payment-go-live`, `reserved-slugs`, `security-batch-a`) | ⛔ menunggu G2, G6 | Jalankan cek tabrakan slug (komentar di `reserved-slugs.sql`) dan `admin_media_url_report()` hanya-baca lebih dulu. |
| G8 | Deploy Next ke production + domain/DNS/HTTPS | ⛔ menunggu G5–G7 | — |
| G9 | Midtrans production | ⛔ jangan sebelum laporan pendapatan diverifikasi | Server key production hanya di secret fungsi production; set `payment_live_since` lewat `admin_payment_go_live()` sebagai super admin MFA tepat sebelum transaksi live pertama. |
