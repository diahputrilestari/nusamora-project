# NusaMora — Runbook DIRECT PRODUCTION DEPLOYMENT (Next.js → https://nusamora.com)

Revisi 30 Nov 2026 sesuai keputusan pemilik: **tanpa domain sementara, tanpa staging tambahan**, langsung ke `https://nusamora.com` (belum ada pelanggan aktif). Supabase production tetap dilindungi backup + preflight. Disusun dari isi repository, bukan asumsi.

> Sesi Claude **tidak punya** kredensial Supabase production maupun akses Hostinger. Semua tindakan production dijalankan pemilik — sebagian besar cukup lewat workflow GitHub **`production`** (`.github/workflows/production.yml`: manual, wajib persetujuan environment `production`, konfirmasi `SAYA-YAKIN-INI-PRODUCTION-NUSAMORA`). Langkah bertanda 👤 hanya bisa dilakukan pemilik.

## 0. Target yang sudah diverifikasi

| Item | Nilai / hasil |
|---|---|
| Repository / branch | `diahputrilestari/nusamora-project` / `rebuild/app` |
| Commit kode | **`a985dd27`** — `next-ci` hijau (unit 58/58, e2e 101/101, pindai rahasia klien bersih), `security-batch-a` hijau. Commit sesudahnya hanya dokumen + workflow `production` (tidak masuk build Next). Hostinger men-deploy HEAD branch; kode yang terbangun identik dengan `a985dd27` (`git diff a985dd27 HEAD -- next/` kosong). |
| Sinkron `landing-page` | Dicek ulang 30 Nov ±06:45 WIB: HEAD `landing-page` = `02e2797d`, sudah ter-merge (`556b61a1`). **Tidak ada commit baru.** Cek lagi tepat sebelum cutover: `git fetch && git log --oneline origin/rebuild/app..origin/landing-page` harus kosong. |
| Root / runtime | `next` / Node.js 22.x (CI memakai 22) |
| Build / start | `npm run build` (prebuild salin aset vanilla + buat `config.js` dari env → `next build` standalone → postbuild salin aset) / `npm run start` (`node .next/standalone/server.js`) |
| Port / HOSTNAME | `PORT` dari Hostinger / **jangan diisi** |
| Callback Auth | `next/src/app/api/auth/callback/route.ts`: tukar `code` PKCE → sesi cookie → redirect relatif ke `?next=` yang dibersihkan |

## 1. Checklist preflight final

- [ ] 👤 Tidak ada commit baru di `landing-page` di luar `rebuild/app` (bagian 0).
- [ ] 👤 GitHub → Settings → Environments → buat **`production`**, required reviewer = Anda; secrets:
  - `PRODUCTION_DB_URL` — Supabase → Connect → **Session pooler** (port 5432, user `postgres.ixzmogwaaajkyltcnwaf`). Bukan transaction pooler 6543, bukan koneksi langsung IPv6.
  - `PRODUCTION_SUPABASE_ACCESS_TOKEN` — supabase.com → Account → Access Tokens (cabut setelah cutover).
  - `BACKUP_PASSPHRASE` — acak panjang; simpan juga di pengelola sandi (tanpa ini backup tidak bisa dibuka).
- [ ] 👤 Actions → **production** → Run workflow: `phase=preflight`. Harus menunjukkan:
  - `Target dikonfirmasi: project ixzm…`, koneksi OK.
  - Prasyarat semua `true` (rsvps, wishes, rl_hit, app_settings, save_invitation, slug_available).
  - `RPC lengkap` dan `tabel lengkap` (objek yang dipanggil Next + mesin undangan). **Bila ada yang hilang → berhenti**, kirim keluarannya ke saya.
  - Tabrakan slug = `0`.
  - Status ketiga SQL (true = sudah pernah diterapkan; aman, semuanya idempoten).
  - `payment_live_since diset: false`.
  - Auth: `captcha aktif: false`; template tidak memuat localhost/domain sementara.
- [ ] 👤 Hostinger: paket mendukung **Node.js Web Apps**; backup berkas situs vanilla (bagian 7 langkah 1).

## 2. Backup dan verifikasi backup

Otomatis lewat workflow (`phase=backup`; juga dijalankan **lebih dulu** di `phase=migrate`), memakai `ops/backup/backup-db.sh` yang sudah diuji di staging (backup/restore 25/25):

1. `pg_dump -Fc --no-owner --no-privileges --schema=public` + data `auth.users`, `auth.identities`, `auth.mfa_factors` (tanpa itu MFA admin hilang setelah restore).
2. `pg_restore -l` kedua arsip, `SHA256SUMS`, tar, enkripsi AES-256 (`openssl -pbkdf2`, passphrase `BACKUP_PASSPHRASE`), checksum arsip.
3. Verifikasi tambahan di workflow: checksum arsip → dekripsi → `SHA256SUMS` isi → `pg_restore -f /dev/null` (membaca dan mendekompresi **seluruh** data) → TOC wajib memuat data `invitations, profiles, invoices, payments, rsvps, wishes, app_settings`.
4. Arsip terenkripsi disimpan sebagai artefak run (`nusamora-production-backup-<run_id>`, 30 hari). 👤 **Unduh dan simpan di luar GitHub.**
5. Catatan: skrip menulis satu baris ke `public.backup_log` (log backup panel admin) — satu-satunya penulisan di fase ini.

Setara manual (mesin dengan PostgreSQL client 17), bila tidak memakai workflow:
```bash
read -rs SUPABASE_DB_URL; export SUPABASE_DB_URL     # tempel string Session pooler; tidak masuk riwayat shell
umask 077; read -rs P; printf '%s' "$P" > ~/.nm-pass; unset P
BACKUP_DIR=~/nusamora-backups BACKUP_PASSPHRASE_FILE=~/.nm-pass bash ops/backup/backup-db.sh
cd ~/nusamora-backups && F=$(ls -1t nusamora-db-*.tar.enc | head -1) && sha256sum -c "$F.sha256"
mkdir -p v && openssl enc -d -aes-256-cbc -pbkdf2 -in "$F" -pass file:$HOME/.nm-pass | tar -x -C v
cd v/nusamora-db-*/ && sha256sum -c SHA256SUMS && pg_restore -f /dev/null public.dump && pg_restore -f /dev/null authstorage.dump
pg_restore -l public.dump | grep -E "TABLE DATA public (invitations|profiles|invoices|payments|rsvps|wishes|app_settings) "
```
Berkas Storage (foto) tidak ada di dump DB dan tidak diubah oleh cutover. Backup Storage opsional: `ops/backup/backup-storage.mjs`.

## 3. SQL production — diverifikasi dari isi berkas

Workflow `phase=migrate`: **backup + verifikasi dulu**, lalu tiap berkas `psql -v ON_ERROR_STOP=1 --single-transaction` (gagal = berkas itu dibatalkan utuh, workflow berhenti), lalu verifikasi hanya-baca. Diuji 30 Nov: ketiganya lulus **dua kali berturut-turut** (idempoten) dalam mode satu transaksi pada salinan rantai skema lokal; juga lulus di Supabase staging #46 dan CI `security-batch-a`.

| # | Berkas | Isi aktual | Dependensi | Dampak ke situs vanilla | Rollback (blok di akhir berkas) |
|---|---|---|---|---|---|
| 1 | `backend/security-batch-a.sql` (langkah 1) | Kolom aditif `rsvps.edit_token_hash`/`code_set_at` + indeks; `revoke select on rsvps` lalu `grant select` kolom aman ke `authenticated`; tabel `security_config` (RLS tertutup); fungsi `guest_limits`, `_guest_rl`, `guest_rsvp_submit`, `guest_rsvp_lookup`, `guest_wish_submit`, `owner_rsvp_*`, `media_url_ok`, `admin_media_url_report`, `log_security_event`, `security_events_purge`; `submit_rsvp`/`submit_wish` lama **tetap ada** (tidak lagi menimpa RSVP berdasarkan nama); `save_invitation` dipatch memakai `media_url_ok` (gagal keras bila pola tidak ditemukan) | `essential-schema.sql`, `security-schema.sql` (`rl_hit`) — blok prasyarat menghentikan berkas bila tidak ada | Kompatibel: vanilla tetap memakai `submit_rsvp`/`submit_wish` (anon tetap boleh, diverifikasi). Foto di editor vanilla kini harus berada di bucket milik pengguna (aturan sama dengan Next). Tidak ada data dihapus. | jalankan ulang `essential-schema.sql`, drop fungsi baru, `grant select on public.rsvps to authenticated`, drop `security_config`. Data RSVP/ucapan tetap. |
| 2 | `backend/payment-go-live.sql` | `payment_live_since` jadi kunci dikenal; pemicu penjaga tulis/hapus (hanya super admin aal2 atau role postgres); `admin_payment_go_live()`, `admin_payment_live_status()`; ekspor/impor konfigurasi tanpa kunci ini. **Tidak mengisi** `payment_live_since` → pembayaran tetap sandbox. | `admin-settings.sql`, `sandbox-separation.sql`, `security-mfa.sql` | Tidak ada | drop pemicu/fungsi baru, jalankan ulang `admin-settings.sql` |
| 3 | `backend/reserved-slugs.sql` | Hanya `create or replace slug_available` dengan daftar rute tercadang (termasuk `preview`, `editor-3d`, `legacy-admin`, `legacy-editor`) | `invitation-schema.sql` | Tidak ada; slug yang sudah ada tidak diubah | jalankan ulang `slug_available` dari `invitation-schema.sql` |

**Tidak dijalankan:** `security-batch-a-step2.sql` (sampai situs vanilla tidak dipakai lagi).
Verifikasi otomatis sesudahnya (hanya baca): fungsi baru ada; `save_invitation` memakai `media_url_ok`; `edit_token_hash` tidak terbaca `authenticated`; `submit_rsvp` vanilla masih bisa dipanggil anon; `payment_live_since` dikenal tapi **tidak diset**; `slug_available` mencadangkan `editor-3d`.

## 4. Edge Function `guest-submit`

Workflow `phase=functions` (setelah `migrate`; menolak berjalan bila `guest_rsvp_submit` belum ada):
1. `RATE_LIMIT_SALT` dibuat acak **hanya bila belum ada** (bila daftar secrets tidak terbaca, workflow berhenti agar salt lama tidak tertimpa). Tidak pernah dicetak.
2. `ALLOWED_ORIGINS` = input (default `https://nusamora.com,https://www.nusamora.com`); origin pertama wajib `https://nusamora.com` (juga dipakai sebagai URL "finish" Midtrans).
3. `supabase functions deploy guest-submit --no-verify-jwt` (sesuai `supabase/config.toml`). **Fungsi pembayaran tidak di-deploy ulang; `MIDTRANS_*` tidak disentuh.**
4. Uji otomatis: preflight CORS dari `https://nusamora.com` harus mendapat `access-control-allow-origin`, dari `https://evil.example` tidak; POST ke slug yang tidak ada harus menjawab JSON galat terkendali (bukan 5xx) — **tidak menulis data**.
5. RSVP/ucapan yang benar-benar tersimpan dan tampil di dashboard diuji di smoke test (bagian 8), karena butuh undangan aktif.

Catatan: `ALLOWED_ORIGINS` adalah secret bersama semua fungsi (termasuk `midtrans-checkout`). Nilai lama tidak bisa dibaca; bila memuat origin lain yang masih dipakai, tambahkan di input.

## 5. Supabase Auth

Workflow `phase=auth` (Management API; CAPTCHA **tidak diubah**):

| Setelan | Nilai |
|---|---|
| Site URL | `https://nusamora.com` |
| Redirect URLs | `https://nusamora.com/api/auth/callback**` (+ `https://www.nusamora.com/api/auth/callback**` bila input `include_www`); entri lama selain localhost/127.0.0.1/hostingersite dipertahankan |

**Kenapa `**`, bukan `https://nusamora.com/api/auth/callback` persis:** kode mengirim `emailRedirectTo`/`redirectTo` = `/api/auth/callback?next=/dashboard` dan `…?next=/atur-password`. Supabase Auth mencocokkan URL lengkap (termasuk query) secara glob; tanpa wildcard, tautan email jatuh ke Site URL (`https://nusamora.com/?code=…`) sehingga konfirmasi/reset sandi tidak selesai. Pola dibatasi pada path callback.

Dicek workflow: `captcha aktif` harus `false` (bila `true`, workflow memberi peringatan — matikan manual di Dashboard → Authentication → Bot and Abuse Protection, karena Turnstile site key masih kosong); template konfirmasi & reset tidak memuat `localhost`/`hostingersite` dan memakai `{{ .ConfirmationURL }}`. 👤 Perbaikan template (bila perlu) di Dashboard → Authentication → Email Templates.

`www`: repo tidak memakai `www.nusamora.com`. Disarankan `www` dialihkan ke apex di hPanel; aktifkan `include_www` hanya bila `www` melayani aplikasi langsung.

## 6. Konfigurasi Hostinger 👤

| Field | Nilai |
|---|---|
| Jenis | Websites → Add website → **Node.js Apps** → import dari GitHub |
| Repository / branch | `diahputrilestari/nusamora-project` / `rebuild/app` (repo **utuh**; build gagal sengaja bila `../assets` tidak ada) |
| Root directory | `next` |
| Node.js | 22.x |
| Build / start | `npm run build` / `npm run start` (atau otomatis untuk Next.js) |
| Port / HOSTNAME | dari Hostinger / jangan diisi |
| Domain | `nusamora.com` (bagian 7) |
| SSL | SSL gratis hPanel aktif + Force HTTPS |

Environment variables (nama dari kode; diisi **sebelum** build pertama):

| Nama | Nilai |
|---|---|
| `APP_ENV` | `production` |
| `NEXT_PUBLIC_SITE_URL` | `https://nusamora.com` |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://ixzmogwaaajkyltcnwaf.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | publishable key production (`sb_publishable_…`) |
| `CSP_MODE` | `report-only` |
| `SUPABASE_PRODUCTION_REF` | `ixzmogwaaajkyltcnwaf` |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | kosong |

Jangan isi service role key, `sb_secret_…`, `MIDTRANS_SERVER_KEY`, `MIDTRANS_SIGNATURE_KEY`, `RATE_LIMIT_SALT`, `LEGACY_ASSETS_ROOT`.
Log build yang benar memuat `[sync-legacy-assets] assets, assets-signature, live disalin ke public/; config.js dibuat (URL dari env).` dan `Aset standalone disalin.`

## 7. Prosedur cutover domain utama 👤

Urutan: **preflight → backup → migrate → functions → auth → Hostinger → smoke test → verify.** Langkah DB dulu agar RSVP dan callback sudah benar saat domain pindah.

1. **Amankan vanilla (rollback):** hPanel → website `nusamora.com` saat ini → unduh arsip `public_html` (File Manager → Compress, atau Backups). Catat cara deploy vanilla saat ini (Git deploy `landing-page` atau unggah manual) dan setelan DNS/SSL. **Jangan menghapus** website/berkas vanilla.
2. Buat aplikasi Node.js (bagian 6) untuk domain `nusamora.com`. Bila hPanel meminta domain dilepas dari website statis lebih dulu, lakukan **tanpa menghapus** berkasnya; lebih aman pindahkan website statis ke subdomain cadangan (mis. `lama.nusamora.com`) agar rollback cukup dengan menukar domain kembali.
3. Tunggu build + start sukses (log build bagian 6; `https://nusamora.com/api/health` → 200).
4. Pastikan SSL aktif dan `http://` dialihkan ke `https://`.
5. Langsung jalankan smoke test (bagian 8). Catat waktu cutover.
6. Jalankan workflow `phase=verify` (ringkasan hanya-baca + uji CORS ulang).

## 8. Checklist smoke test production

Uji operasi sungguhan, bukan sekadar status HTTP. Tanpa uang sungguhan; Midtrans tetap **sandbox**.

**Autentikasi**
- [ ] Register email baru → email konfirmasi tiba; tautannya berdomain `nusamora.com` (bukan localhost) → mendarat di `/dashboard` dalam keadaan masuk.
- [ ] Logout → login → `/dashboard`. Sandi salah → pesan generik.
- [ ] Lupa sandi → email → tautan `nusamora.com/api/auth/callback…` → `/atur-password` → sandi baru → login dengan sandi baru berhasil, sandi lama gagal.
- [ ] `/masuk`, `/daftar`, `/akun` lama dialihkan ke rute baru.

**Undangan**
- [ ] Essential: `/buat` → editor (isi data, foto) → status "tersimpan" → **Pratinjau** menampilkan isi yang baru disimpan.
- [ ] Signature: buat → **Pengaturan 3D lanjutan** (`/editor-3d`) terbuka tanpa login ulang → ubah scene → simpan → muat ulang: nilai tetap → Pratinjau membuka build 3D tema.
- [ ] Luxe: buat → editor 3D lanjutan bagian venue → simpan; venue live `/live/` (termasuk Demon Hunter & Halloween) tampil.
- [ ] 14 template 3D: `https://nusamora.com/assets-signature/invite/<tema>/?demo=1` → animasi 3D tampil, tidak blank: `minang-royal, keraton-jawa, betawi-heritage, dusk-flower-garden, golden-hour-estate, chinese-imperial, korean-royal, bali-royal, sundanese-royal, bugis-makassar-royal, malay-royal, football-champions, hut-ri-17-agustus, corporate-anniversary-25`.
- [ ] Halaman publik: undangan uji aktif (lihat Pembayaran) → `/<slug>` tampil dengan tema; `/slug-tidak-ada` → 404; `/en/<slug>` tampil.

**Tamu**
- [ ] Di undangan aktif (jendela privat): kirim RSVP + ucapan → pesan sukses.
- [ ] Data tersimpan: `/dashboard/tamu` tab RSVP & Ucapan menampilkannya (opsional SQL hanya-baca: `select count(*) from public.rsvps where invitation_id = '<id>';`).
- [ ] Tambah tamu → salin tautan pribadi → buka di jendela privat → nama tamu di sampul, status "Dibuka".
- [ ] Unduh CSV RSVP (terbuka benar di spreadsheet); sembunyikan ucapan → hilang dari halaman undangan.

**Admin**
- [ ] `/admin` tanpa login → halaman login; akun pelanggan → 404.
- [ ] Admin → (MFA wajib) `/admin-keamanan` → TOTP → panel admin, data modul tampil.
- [ ] Admin berperan terbatas tidak bisa membuka modul di luar izinnya.
- [ ] Logout dari aplikasi → `/admin` meminta login lagi.

**Pembayaran (sandbox)**
- [ ] Editor → bayar → diarahkan ke `app.sandbox.midtrans.com` (bukan `app.midtrans.com`). Batalkan, atau selesaikan dengan **simulator sandbox** untuk mengaktifkan undangan uji.
- [ ] `/pembayaran?order_id=…` menampilkan status dari DB; invoice muncul di dashboard; laporan admin mencatatnya sebagai **sandbox**, pendapatan live tetap 0.

**Media**
- [ ] Unggah foto sampul + galeri → foto muncul; hapus satu foto.
- [ ] Foto tampil di pratinjau draft dan halaman publik undangan aktif (URL `…supabase.co/storage/v1/object/public/invitation-media/<uid>/…`).

**Teknis**
- [ ] Header: `Content-Security-Policy-Report-Only`, `Strict-Transport-Security`, tanpa `x-powered-by`. `/sitemap.xml` & `/robots.txt` memakai `https://nusamora.com`.

## 9. Prosedur rollback

1. Masalah kritis → 👤 hPanel: kembalikan domain `nusamora.com` ke website statis vanilla (atau aktifkan kembali dari arsip/Git `landing-page`). Site URL Supabase tetap `https://nusamora.com` (berlaku untuk keduanya).
2. **Jangan rollback SQL otomatis.** Ketiga SQL kompatibel dengan vanilla (`submit_rsvp`/`submit_wish` tetap dapat dipanggil anon — diverifikasi). RSVP/ucapan yang masuk lewat Next ada di tabel yang sama dan tetap terbaca vanilla.
3. Redirect URL `…/api/auth/callback**` boleh tetap ada (tidak mengganggu vanilla).
4. Restore backup hanya bila kerusakan data terverifikasi: `ops/backup/restore-db.sh` (penjaga production: wajib `ALLOW_PRODUCTION_RESTORE=ya-pulihkan-production`).
5. Catat waktu, gejala, log Node Hostinger, log Edge Function, langkah pemulihan.

## 10. Risiko yang masih tersisa

| Risiko | Mitigasi |
|---|---|
| Objek DB yang dipakai Next mungkin belum ada di production (production belum pernah dicek dari sesi ini) | Preflight `RPC lengkap / tabel lengkap`; berhenti bila ada yang hilang |
| Callback di balik proxy Hostinger baru diperbaiki (Location relatif); belum teruji di Hostinger nyata | Smoke test registrasi + lupa sandi; rollback domain bila gagal |
| Jembatan sesi ke panel admin & editor 3D vanilla belum diuji dengan akun admin sungguhan | Smoke test admin + MFA |
| Perilaku hPanel saat memindahkan domain dari website statis ke Node.js app tidak bisa saya verifikasi | Backup berkas vanilla dulu; pertahankan website statis (subdomain cadangan) |
| `ALLOWED_ORIGINS` menimpa nilai lama (tidak terbaca) | Input workflow; tambahkan origin lama bila diketahui |
| Plan Free: tanpa backup harian, tanpa lockout per akun, tanpa cek sandi bocor, jeda 7 hari tidak aktif | Backup manual/terjadwal; keputusan upgrade pemilik |
| Halaman vanilla (3D, live, admin, editor 3D) memakai CSP `'unsafe-inline'`; CSP aplikasi masih report-only | Sama dengan situs saat ini; enforce setelah laporan bersih |
| CAPTCHA belum aktif | Turnstile setelah stabil |
| Belum di Next: tiket bantuan, invoice PDF, afiliasi | Disepakati non-blocking |

## 11. Batas pasca-cutover (persetujuan terpisah)

Turnstile production · `CSP_MODE=enforce` · `security-batch-a-step2.sql` · Midtrans production (`payment_live_since`).

## 12. Tindakan yang hanya bisa dilakukan pemilik

1. Buat environment `production` + 3 secrets (bagian 1).
2. Jalankan workflow `production` berurutan: `preflight` → `migrate` (sudah termasuk backup + verifikasi) → `functions` → `auth`; setujui tiap run; unduh artefak backup.
3. Backup berkas vanilla di hPanel; buat Node.js app + env + SSL; pindahkan domain.
4. Smoke test; `verify`; rollback domain bila perlu.
5. Cabut `PRODUCTION_SUPABASE_ACCESS_TOKEN` setelah selesai (disarankan).

## 13. Log eksekusi cutover (30 Nov 2026)

| Waktu (WIB) | Langkah | Hasil |
|---|---|---|
| 08:03 | workflow `production` #1 `preflight` | prasyarat lengkap, RPC/tabel lengkap, 0 tabrakan slug, 3 SQL belum diterapkan, CAPTCHA mati |
| 08:14 | #2 `migrate` | backup terenkripsi 2,4 MB diverifikasi (artefak `nusamora-production-backup-46333699068`), 3 SQL OK, verifikasi OK |
| 08:32 | #3 `functions` | `RATE_LIMIT_SALT` lama dipertahankan, `ALLOWED_ORIGINS=https://nusamora.com,https://www.nusamora.com`, `guest-submit` ter-deploy, CORS OK |
| 08:33 | #4 `auth` | gagal 403 (token tidak boleh mengubah setelan Auth); diganti manual di Dashboard: Site URL `https://nusamora.com`, redirect `https://nusamora.com/**`, `https://www.nusamora.com/**` |
| 08:50–09:05 | hPanel: Web app (sebelumnya `wheat-gazelle-601500.hostingersite.com`, deploy dari `landing-page`) | env diperbarui (`APP_ENV`, `SUPABASE_PRODUCTION_REF`, `NEXT_PUBLIC_SITE_URL=https://nusamora.com`), branch → `rebuild/app`, build `10f6d9f5` selesai; cek alamat sementara: health/production/supabase ok, halaman utama, aset vanilla, 3D, live, 404 |
| ±09:08 | hPanel: hubungkan `nusamora.com` ke Web app | domain terhubung; website PHP/HTML vanilla dipindahkan ke `adept-sandybrown-spider-75.hostingersite.com` (tidak dihapus) |
| ±09:12 | verifikasi publik | `https://nusamora.com/en` (hanya ada di Next) tampil; `robots.txt` aplikasi Next aktif |

| 09:21–09:45 | smoke test otomatis di `nusamora.com` | halaman publik/auth 200, rute terlindung dialihkan ke login, 404 sungguhan, CSP + HSTS, `robots.txt`/`sitemap.xml` aplikasi Next, venue live tampil, mesin 2D (demo) tampil. **Temuan:** 14 template 3D hitam — web server statis Hostinger (hcdn) mengirim `.mjs` sebagai `text/plain` dan header `next.config` tidak berlaku untuk berkas statis. Diperbaiki `965ce9e8`: `.mjs` disajikan route `app/assets/[...path]` (Content-Type JavaScript); diverifikasi: ke-14 template memuat canvas 3D. |
| 09:41–10:20 | permintaan pemilik: tampilan harus sama dengan situs lama | `69fba4b6`, `9b9c3ba7`: mode tampilan bawaan **vanilla** — semua halaman situs lama disajikan apa adanya oleh route `app/vp` (pemetaan URL setara `.htaccess`); URL rebuild (`/login`, `/dashboard`, `/en/…`) dialihkan (307) ke halaman lama; `auth.js`/`dashboard.js`/`konten.js`/`dating.js` memakai sesi cookie bersama. Halaman React tetap ada di balik `UI_MODE=next`. Diverifikasi di `nusamora.com`: beranda, template, kategori, paket, artikel (prerender), bantuan, portofolio, masuk/daftar, akun, buat, editor, pembayaran, preview, legal, cari teman. |

**Rollback:** hPanel → Web app `nusamora.com` → Domain → ganti ke domain sementara, lalu hubungkan `nusamora.com` ke website PHP/HTML `adept-sandybrown-spider-75.hostingersite.com`. SQL tidak perlu dibalik.
