# NusaMora — Runbook cutover production Next.js (Hostinger)

Disusun 30 Nov 2026 dari isi repository (kode, workflow, SQL), bukan dari asumsi. **Belum ada yang dideploy dan Supabase production belum disentuh.** Setiap langkah bertanda 👤 hanya bisa dilakukan pemilik.

## 0. Hasil audit final repository

| Item | Hasil |
|---|---|
| Branch deploy | `rebuild/app` (GitHub `diahputrilestari/nusamora-project`) |
| Commit kandidat | **`a985dd27`** — `next-ci` hijau (unit 58/58, e2e 101/101, pindai rahasia bersih: 48 JS klien + config.js), `security-batch-a` hijau. Commit setelahnya hanya dokumentasi. Remote = lokal, working tree bersih. |
| Perubahan dari 4ab40b3e | (1) **Merge `landing-page`**: 4 commit production terbaru (venue Live *Demon Hunter* & *Halloween*, 29–30 Nov) belum ada di `rebuild/app`; tanpa merge, cutover akan menghilangkan venue itu. (2) Callback Auth memakai Location relatif (lihat Keamanan B1). (3) Slug `editor-3d`, `legacy-admin`, `legacy-editor` dicadangkan. (4) CI memindai bundle klien terhadap rahasia. |
| Batch 3 selector | Diperbaiki (`e2e/account-guests.spec.ts`); lulus sejak `f7866f69`. |
| Lockfile | `next/package-lock.json` ada; CI `npm ci` + `check-safe-versions` + `npm audit --omit=dev` lulus. |
| Node | CI memakai Node **22**; `engines >=20.9.0`. |
| Build | `npm run build` = `prebuild` (salin `../assets`, `../assets-signature`, `../live` ke `public/`, buat `public/assets/config.js` dari env, salin `admin.html`/`admin-keamanan.html`/`editor.html` ke `legacy-pages/`) → `next build` (standalone) → `postbuild` (salin `public/`, `.next/static`, `legacy-pages/` ke `.next/standalone`). Ukuran standalone ±0,6 GB + aset ±0,5 GB. |
| Rahasia di klien | Tidak ada: uji unit `security-guard` + langkah CI baru memindai `.next/static` dan `config.js` (`sb_secret_`, Server Key Midtrans, `RATE_LIMIT_SALT`, service role). |
| Catatan landing-page | `ops/stack/apply-sql.sh` di `landing-page` memuat nama berkas yang tidak ada (`admin-live-theme-assets-`, `admin-live-theme-halloween-maroon`) — hanya memengaruhi harness staging; versi di `rebuild/app` sudah benar. |

## 1. Pengaturan Hostinger 👤

hPanel → **Websites → Add website → Node.js Apps** (deploy dari GitHub). Paket harus mendukung Node.js (Business / Cloud).

| Field | Nilai |
|---|---|
| Repository | `diahputrilestari/nusamora-project` (beri akses GitHub App Hostinger) |
| Branch | `rebuild/app` |
| Root directory | `next` — repo harus ter-clone utuh (build membaca `../assets`; bila tidak ada, build **gagal sengaja**) |
| Framework | Next.js |
| Node.js | **22.x** |
| Package manager | npm (lockfile tersedia) |
| Build command | `npm run build` |
| Start command | `npm run start` (= `node .next/standalone/server.js`); biarkan otomatis bila hPanel mendeteksi Next.js |
| Port | Jangan diatur manual; server membaca `PORT` yang diberikan Hostinger |
| `HOSTNAME` | **Jangan diisi** (terutama jangan IP) |
| Domain | Mulai di domain sementara `*.hostingersite.com`; `nusamora.com` dipindah hanya setelah smoke test lulus |
| SSL | SSL gratis terkelola hPanel; aktifkan untuk domain sementara dan, saat cutover, untuk `nusamora.com` (+ `www` bila dipakai). Aktifkan "Force HTTPS". HSTS sudah dikirim aplikasi (`max-age=604800`). |

## 2. Environment variables (dari kode: `next/src/**`, `next.config.ts`, `scripts/`)

Diisi di dashboard Node.js Hostinger **sebelum build pertama**. `NEXT_PUBLIC_*` ditanam saat build → ubah nilai = build ulang.

| Nama | Nilai production | Wajib | Rahasia | Dipakai di |
|---|---|---|---|---|
| `APP_ENV` | `production` | Ya | Tidak | `lib/config/environment.ts` (pemisahan staging/production) |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://ixzmogwaaajkyltcnwaf.supabase.co` | Ya | Tidak | klien Supabase server/browser, `config.js` vanilla |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | publishable key project production (`sb_publishable_…`, sama dengan `assets/config.js` vanilla) | Ya | Tidak (dilindungi RLS) | idem; build menolak kunci `sb_secret_`/service role |
| `NEXT_PUBLIC_SITE_URL` | domain sementara saat uji, lalu `https://nusamora.com` (build ulang saat cutover) | Ya | Tidak | canonical, hreflang, sitemap, robots, tautan tamu |
| `CSP_MODE` | `report-only` (awal) → `enforce` setelah laporan bersih | Tidak (default report-only) | Tidak | middleware + header halaman vanilla |
| `SUPABASE_PRODUCTION_REF` | `ixzmogwaaajkyltcnwaf` | Tidak di production (wajib di staging) | Tidak | penjaga agar staging tidak memakai project production |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | **kosong** saat cutover; diisi bersamaan dengan secret di Supabase (bagian 6) | Tidak | Tidak | widget CAPTCHA login/daftar/lupa sandi |

**Tidak boleh ada di Hostinger:** service role key, `sb_secret_…`, `MIDTRANS_SERVER_KEY`, `MIDTRANS_SIGNATURE_KEY`, `RATE_LIMIT_SALT` (semuanya hanya di `supabase secrets` Edge Function).
`NODE_ENV` diatur Next sendiri. `LEGACY_ASSETS_ROOT` hanya untuk uji lokal; jangan diisi.

## 3. Supabase production — SQL dan Edge Function 👤

### 3.1 Prasyarat wajib (sebelum SQL apa pun)
1. **Backup**: Dashboard → Database → Backups. Plan Free **tidak punya backup harian**, jadi lakukan `pg_dump` manual (atau `ops/backup/backup-db.sh` bila dipakai) ke penyimpanan Anda, dan catat waktunya.
2. Pastikan target: SQL Editor menampilkan project **`ixzmogwaaajkyltcnwaf`** (bukan staging).
3. Cek tabrakan slug (hanya baca) — salin query `select slug, status, created_at …` dari komentar baris 4 `backend/reserved-slugs.sql`, tambahkan `'editor-3d','legacy-admin','legacy-editor'` ke array. Hasil harus 0 baris; bila ada, hubungi pemilik undangan sebelum cutover (slug itu tidak akan terjangkau).
4. Cek prasyarat sudah ada (hanya baca):
   `select to_regclass('public.rsvps'), to_regclass('public.wishes'), to_regprocedure('public.rl_hit(text,integer,integer,text)'), to_regclass('public.app_settings'), to_regprocedure('public.save_invitation(uuid,text,date,jsonb)');` — semua harus tidak NULL.

### 3.2 Urutan dan risiko

| # | Berkas | Dependensi | Idempoten | Destructive? | Rollback |
|---|---|---|---|---|---|
| 1 | `backend/security-batch-a.sql` (**langkah 1 saja**) | `essential-schema.sql`, `security-schema.sql` (`rl_hit`); gagal keras bila tidak ada | Ya (`if not exists`, `create or replace`, patch `save_invitation` mendeteksi sudah diterapkan) | Tidak menghapus data. **Mengubah hak akses**: `revoke select on rsvps` lalu grant kolom tertentu (kolom `edit_token_hash` tidak terbaca klien); `submit_rsvp` lama diperketat (tidak menimpa berdasarkan nama); `save_invitation` memakai `media_url_ok` (foto harus di bucket milik pengguna) | Bagian bawah berkas (jalankan ulang `essential-schema.sql`, drop fungsi baru, `grant select on public.rsvps to authenticated`) |
| 2 | `backend/payment-go-live.sql` | `admin-settings.sql`, `sandbox-separation.sql`, `security-mfa.sql` | Ya | Tidak; menambah kunci dikenal + pemicu penjaga hapus. **Tidak** mengisi `payment_live_since` | Bagian bawah berkas |
| 3 | `backend/reserved-slugs.sql` | `invitation-schema.sql` | Ya (hanya `create or replace slug_available`) | Tidak; slug yang sudah ada tidak diubah | Jalankan ulang `slug_available` dari `invitation-schema.sql` |

Ketiganya sudah lulus di Supabase staging (staging #46) dan di CI `security-batch-a` (dalam transaksi ROLLBACK).
**Jangan** menjalankan `security-batch-a-step2.sql` sebelum Next stabil di production (step 2 mencabut RPC lama `submit_rsvp`/`submit_wish` yang masih dipakai situs vanilla cadangan).

### 3.3 Edge Function `guest-submit` — WAJIB sebelum cutover
Mesin undangan di Next mengirim RSVP/ucapan lewat Edge Function **`guest-submit`** (situs vanilla saat ini masih memakai RPC lama `submit_rsvp`/`submit_wish`). Tanpa langkah ini RSVP & ucapan **gagal** setelah cutover.
1. `supabase secrets set RATE_LIMIT_SALT=<acak ≥32 karakter>` (bila belum ada) — project production.
2. `supabase functions deploy guest-submit --project-ref ixzmogwaaajkyltcnwaf`.
3. `ALLOWED_ORIGINS` (secret bersama semua fungsi): `https://nusamora.com,https://www.nusamora.com,https://<domain-sementara>` — **domain production di urutan pertama** (dipakai sebagai URL "finish" Midtrans bila origin tidak cocok). Hapus domain sementara setelah cutover.
4. Fungsi lain (`midtrans-checkout`, `midtrans-sync`, `midtrans-webhook`) tidak diubah oleh rebuild; cukup pastikan `ALLOWED_ORIGINS` di atas.
5. Opsional (A3): `insert into public.security_config(key, value) values ('storage_public_base', '"https://ixzmogwaaajkyltcnwaf.supabase.co"') on conflict (key) do update set value = excluded.value;`

## 4. Supabase Auth — URL 👤 (Dashboard → Authentication → URL Configuration)

Aplikasi memakai satu callback: **`/api/auth/callback`** (PKCE `code` → sesi cookie → `?next=` yang dibersihkan). Pemakai:
- Konfirmasi email registrasi: `emailRedirectTo = <origin>/api/auth/callback?next=/dashboard`
- Lupa sandi: `redirectTo = <origin>/api/auth/callback?next=/atur-password` (en: `/en/reset-password`)
- Login email+sandi tidak memakai redirect.

| Setelan | Nilai |
|---|---|
| Site URL | saat uji: `https://<domain-sementara>`; saat cutover: `https://nusamora.com` |
| Redirect URLs (tambahkan) | `https://<domain-sementara>/api/auth/callback**` (hapus setelah cutover) · `https://nusamora.com/api/auth/callback**` · `https://www.nusamora.com/api/auth/callback**` (hanya bila `www` dipakai; lebih baik `www` dialihkan ke apex) |
| Email templates | Pastikan template "Confirm signup" dan "Reset password" memakai `{{ .ConfirmationURL }}` (bawaan), bukan URL statis ke `/masuk` vanilla. |
| Bot and Abuse Protection (CAPTCHA) | **Harus MATI saat cutover** (site key belum diisi). Dinyalakan di bagian 6. |
| Rate limits | Biarkan setelan yang sudah diuji (per-IP; kini IP pengguna karena auth berjalan dari browser). |

`/masuk`, `/daftar`, `/akun` lama otomatis dialihkan ke `/login`, `/register`, `/dashboard`.

## 5. Checklist smoke test (domain sementara, lalu ulang inti setelah cutover)

Tanpa transaksi uang sungguhan. Midtrans tetap **sandbox** (`MIDTRANS_IS_PRODUCTION` tidak diubah, `payment_live_since` tidak diisi). Pakai akun uji milik pemilik.

**Umum**
- [ ] `/api/health` 200; `/`, `/paket`, `/template`, `/artikel`, satu artikel, `/en` tampil; `/sitemap.xml`, `/robots.txt` memakai domain benar.
- [ ] Header respons: `Content-Security-Policy-Report-Only` ada, HSTS ada, tidak ada `x-powered-by`.

**Pelanggan**
- [ ] Registrasi email baru → email konfirmasi → tautan membuka `/api/auth/callback` → mendarat di `/dashboard` **di domain yang sama** (bukan localhost).
- [ ] Logout → login → `/dashboard`. Lupa sandi → email → `/atur-password` → sandi baru → login dengan sandi baru.
- [ ] `/login` dengan sandi salah 1x → pesan generik.
- [ ] `/dashboard/akun`: ubah nama + WhatsApp; ganti sandi.
- [ ] Buat undangan Essential (`/buat`) → editor: isi data, unggah foto sampul + galeri (WebP), hapus satu foto → **Pratinjau** (ponsel/desktop) menampilkan draft.
- [ ] Buat undangan Signature → editor → **Pengaturan 3D lanjutan** (`/editor-3d`) terbuka tanpa diminta login lagi; ubah scene, simpan; kembali → **Pratinjau** membuka build 3D.
- [ ] Luxe (bila ada data uji): editor 3D lanjutan bagian venue/live.
- [ ] 14 template 3D tampil: `/assets-signature/invite/<tema>/?demo=1` untuk `minang-royal, keraton-jawa, betawi-heritage, dusk-flower-garden, golden-hour-estate, chinese-imperial, korean-royal, bali-royal, sundanese-royal, bugis-makassar-royal, malay-royal, football-champions, hut-ri-17-agustus, corporate-anniversary-25`; galeri `/template` menautkan demo yang sama.
- [ ] Venue Live: `/live/` + venue baru *Demon Hunter* & *Halloween* (dari admin/demo).
- [ ] `/dashboard/tamu`: tambah tamu, salin tautan pribadi, buka di jendela privat → nama tamu tampil di sampul, status menjadi "Dibuka"; tombol WhatsApp membuka wa.me.
- [ ] Undangan **aktif yang sudah ada** di production (`/<slug>` beberapa pelanggan): tampil seperti di situs vanilla, musik/peta/galeri jalan.
- [ ] RSVP + ucapan di undangan aktif milik pemilik (jendela privat) → masuk ke `/dashboard/tamu` tab RSVP/Ucapan; sembunyikan ucapan; unduh CSV.
- [ ] Checkout sandbox: dari editor → halaman Midtrans **sandbox** (`app.sandbox.midtrans.com`) → batalkan / bayar dengan simulator sandbox saja → `/pembayaran?order_id=…` menampilkan status dari DB; invoice tampil di dashboard (sandbox).

**Admin**
- [ ] `/admin` tanpa login → `/login?next=/admin`; akun pelanggan → 404.
- [ ] Akun admin → `/admin` → (bila MFA diwajibkan) `/admin-keamanan` → verifikasi TOTP → panel admin; data modul tampil.
- [ ] Admin dengan peran terbatas: modul di luar izinnya tidak tampil/ditolak.
- [ ] Laporan transaksi/invoice admin: transaksi sandbox tercatat sebagai sandbox, pendapatan live 0.
- [ ] Logout dari aplikasi Next juga mengakhiri sesi di panel admin (muat ulang `/admin` → login).

**Notifikasi**
- [ ] Email Auth (konfirmasi, reset) terkirim dari pengirim yang benar.
- [ ] Notifikasi WhatsApp/email transaksi (`notify-dispatch`) — sama dengan perilaku vanilla; jalur tidak diubah oleh rebuild.

## 6. Langkah deploy

1. 👤 Backup + SQL (bagian 3.1–3.2) + `guest-submit`/secrets (3.3). Situs vanilla tetap melayani; SQL langkah 1 kompatibel mundur.
2. 👤 Buat aplikasi Node.js di domain sementara (bagian 1) + env (bagian 2, `NEXT_PUBLIC_SITE_URL=https://<domain-sementara>`). Tunggu build selesai; periksa log build berisi `[sync-legacy-assets] … URL dari env`.
3. 👤 Supabase Auth: tambahkan redirect domain sementara (bagian 4).
4. Smoke test bagian 5 di domain sementara. Catat kegagalan; jangan lanjut bila ada pemblokir (login, RSVP, pratinjau, admin).
5. 👤 Cutover: ubah `NEXT_PUBLIC_SITE_URL=https://nusamora.com` → build ulang; Supabase Auth Site URL = `https://nusamora.com`; di hPanel pindahkan domain `nusamora.com` (dan `www`) dari situs statis vanilla ke aplikasi Node.js; pastikan SSL aktif.
6. Ulangi inti smoke test di `https://nusamora.com` (login, undangan aktif, RSVP, admin, checkout sandbox sampai Midtrans lalu batal).
7. Pantau 24–48 jam: log Node Hostinger, laporan CSP (`/api/csp-report` di log), log Edge Function `guest-submit`/`midtrans-*`.
8. Setelah stabil (👤, masing-masing persetujuan terpisah):
   - Turnstile production: widget Cloudflare untuk `nusamora.com` → secret di Supabase (Bot and Abuse Protection, provider Turnstile) **dan** `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + build ulang, berdekatan waktunya. Uji login/daftar/lupa sandi.
   - `CSP_MODE=enforce` + build ulang, setelah laporan CSP bersih.
   - `security-batch-a-step2.sql` (situs vanilla sudah tidak melayani).
   - Midtrans production sesuai prosedur `payment_live_since` (`admin_payment_go_live()` oleh super admin aal2) — terpisah, setelah konfigurasi & laporan pendapatan diverifikasi.

## 7. Rollback

| Situasi | Tindakan |
|---|---|
| Masalah di domain sementara | Tidak ada dampak ke pengguna; perbaiki lalu build ulang. |
| Masalah setelah cutover | 👤 hPanel: kembalikan domain `nusamora.com` ke situs statis vanilla (file `landing-page` masih ada). Supabase Auth Site URL kembali ke `https://nusamora.com` (sama). Tidak perlu rollback SQL: langkah 1 kompatibel mundur, vanilla tetap memakai `submit_rsvp`/`submit_wish`. |
| Masalah karena SQL | Jalankan blok ROLLBACK di bawah masing-masing berkas (bagian 3.2) — data RSVP/ucapan/invoice tidak hilang. Restore backup hanya bila data rusak. |
| Build gagal di Hostinger | Situs vanilla tidak terdampak (domain belum dipindah). Lihat log: biasanya root bukan `next`, repo tidak utuh, atau env kosong. |

Catatan: RSVP/ucapan yang masuk lewat Next selama cutover tersimpan di tabel yang sama (`rsvps`, `wishes`) dan tetap terbaca dari vanilla setelah rollback.

## 8. Tinjauan keamanan terfokus

| # | Area | Temuan | Status |
|---|---|---|---|
| B1 | Redirect Auth | Callback mengalihkan ke `url.origin`; di standalone di balik proxy, origin bisa host internal (localhost) → tautan konfirmasi/reset mendarat di alamat salah. | **Diperbaiki** (Location relatif), commit `872bd2c6`. Diverifikasi di smoke test (registrasi & lupa sandi). |
| B2 | RSVP/ucapan | Next memakai `guest-submit` (batas laju server, kode edit ber-hash); butuh SQL batch A + deploy fungsi. | **Pemblokir pemilik** (bagian 3.3). |
| B3 | Kode production tertinggal | `landing-page` punya 4 commit baru yang belum di `rebuild/app`. | **Diperbaiki** (merge `556b61a1`). Setiap commit baru ke `landing-page` sebelum cutover harus di-merge lagi. |
| — | Editor 3D vanilla | Wajib login di server; kepemilikan + validasi konten/foto di `save_invitation` (RLS, `media_url_ok`). CSP halaman vanilla `'unsafe-inline'` (sama dengan situs saat ini). | Risiko diterima |
| — | Panel admin | HTML hanya untuk admin terdaftar (server); izin per modul + MFA aal2 di DB (CI `admin*`, staging verify MFA 51/51). Sesi satu sumber (cookie) sehingga tidak ada refresh token ganda. | OK; verifikasi MFA di smoke test |
| — | CSP | Aplikasi: nonce + `strict-dynamic`; mode report-only dulu. | OK |
| — | Turnstile | Kode siap; production mati sampai bagian 6. CAPTCHA Supabase harus mati saat cutover. | OK (urutan) |
| — | Rate limit | Auth per-IP memakai IP pengguna (browser); tamu lewat `guest-submit`; aksi tamu pemilik `_rl` di DB. Plan Free: tanpa lockout per akun (diterima pemilik). | Risiko diterima |
| — | RLS / Storage | Tidak ada perubahan RLS/policy oleh rebuild; unggahan ke `invitation-media/<uid>/…` sama dengan vanilla; baca draft lewat RLS pemilik. | OK |
| — | Webhook pembayaran | `midtrans-webhook` tidak berubah: tanda tangan SHA-512 dibandingkan waktu-konstan, nominal & status divalidasi DB; URL notifikasi tetap di Supabase (tidak terpengaruh pindah hosting). | OK |
| — | Rahasia | Tidak ada di bundle klien (pindai CI). | OK |

## 9. Tindakan yang hanya bisa dilakukan pemilik

1. Backup production + cek tabrakan slug + cek prasyarat (3.1).
2. Jalankan 3 SQL berurutan (3.2).
3. `RATE_LIMIT_SALT`, deploy `guest-submit`, `ALLOWED_ORIGINS` (3.3).
4. Buat aplikasi Node.js Hostinger + env + SSL (1, 2).
5. Supabase Auth URL Configuration + cek template email + pastikan CAPTCHA mati (4).
6. Jalankan smoke test, putuskan cutover, pindahkan domain (5, 6).
7. Keputusan pasca-stabil: Turnstile, CSP enforce, step 2 batch A, Midtrans production (6.8).
