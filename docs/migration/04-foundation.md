# Fondasi Next.js (`rebuild/foundation`)

Status: fondasi saja. Belum ada fitur produk yang dipindahkan, belum dideploy, dan production frontend tidak diubah.
Dasar branch: `security/batch-a-remediation` (Batch A + `landing-page` @ `84d3f91`). Semua verifikasi build/tes
berjalan di GitHub Actions (`next-ci`), karena registry npm diblokir di lingkungan pengembangan agen.

## 1. Arsitektur

```text
next/src/
  app/
    [locale]/(marketing)/          beranda (dimigrasi di Fase 2)
    [locale]/(auth)/login/         /login, /en/login (Server Action)
    [locale]/(dashboard)/          requireUser() di layout DAN tiap halaman; /dashboard, /en/dashboard
    [locale]/(admin)/              requireAdmin() + MFA dari DB di layout; /admin, /en/admin
    [locale]/(public-invitation)/[slug]/   /<slug>, /en/<slug> (noindex, no-referrer)
    [locale]/[...rest]/            404 dinamis (bernonce)
    api/health, api/csp-report, api/auth/callback   di luar middleware locale
    global-error.tsx               boundary paling luar
  components/ui/                   Button, Field, Card, Alert, Spinner, Skeleton, EmptyState, Badge, Container, cn
  components/layout/               Header, LanguageSwitcher
  features/auth/                   actions.ts (login/logout), LoginForm.tsx
  features/invitations/            public.ts (RPC get_public_invitation)
  lib/routing/routes.ts            resolusi rute + segmen tercadang (sumber kebenaran tunggal)
  lib/auth/                        session.ts (getUser, requireUser, requireAdmin), redirect.ts (safeNextPath)
  lib/config/environment.ts        APP_ENV + pengaman staging vs production
  lib/log/logger.ts                logging JSON dengan redaksi
  lib/security/                    csp.ts, url.ts (httpsUrl, mediaUrl A3)
  lib/supabase/                    server.ts, client.ts, middleware.ts (@supabase/ssr)
tests/unit/                        node --test (tanpa dependensi tambahan)
e2e/                               Playwright + Supabase tiruan
```

Aturan:
- **Server Components bawaan.** Client Component hanya untuk interaksi (LoginForm, LanguageSwitcher, GuestPanel).
- **Otorisasi di server, di setiap halaman.**
  - Layout grup memanggil `requireUser` atau `requireAdmin`, **dan setiap `page.tsx` serta Server Action terlindungi memanggilnya lagi**.
  - Alasannya, Next merender layout dan halaman secara paralel. Uji e2e membuktikan redirect dari layout saja masih mengirim payload RSC halaman di badan respons 307. Aturan ini dijaga tes `security-guard`.
  - Database tetap penentu akhir (RLS, `has_perm`, `mfa_ok`). UI tersembunyi tidak dianggap pengaman.
- **Tanpa service role di Next.js.** Operasi istimewa tetap di Edge Functions. Tes `security-guard` gagal bila service role, Midtrans Server Key, atau `RATE_LIMIT_SALT` dirujuk di `src/`.
- **Identitas server dari `auth.getUser()`**, tidak pernah dari `getSession()` (dijaga tes).
- **Tanpa `dangerouslySetInnerHTML`** (dijaga tes).

## 2. Strategi rute dan bahasa

| URL | Hasil |
| --- | --- |
| `/`, `/login`, `/dashboard`, `/admin` | Bahasa Indonesia, tanpa awalan, tanpa redirect |
| `/en`, `/en/login`, `/en/dashboard`, `/en/admin` | Bahasa Inggris |
| `/<slug>` | Undangan (URL lama tetap jalan) |
| `/en/<slug>` | Undangan dengan antarmuka Inggris |
| `/id/...` | 307 ke bentuk tanpa awalan (satu URL kanonis) |
| `/fr`, `/fr/...` | 404 (bukan locale; `fr` < 3 karakter jadi bukan slug) |
| `/paket`, `/artikel`, ... (tercadang) | 404 di Next.js, tidak pernah memanggil RPC undangan. Selama migrasi rute ini tetap dilayani situs lama |
| `/login` (bahasa id) | Nama internal; tidak menjadi halaman kedua |

- next-intl `localePrefix: "as-needed"`, `localeDetection: false`. URL adalah sumber kebenaran: tidak ada redirect berdasarkan Accept-Language atau cookie, sehingga tautan undangan selalu membuka bahasa yang sama.
- Locale (`id`, `en`) panjangnya 2 karakter, sedangkan slug minimal 3 karakter (constraint DB). Keduanya tidak bisa bertabrakan.
- `RESERVED_SEGMENTS` di `lib/routing/routes.ts` berisi semua rute Next.js dan rute situs lama. Tes memeriksa tiga hal:
  1. Setiap folder rute statis terdaftar.
  2. Setiap pathname publik tercadang.
  3. Setiap segmen tercadang juga ditolak `slug_available` di database, kecuali celah yang terdokumentasi (`KNOWN_DB_GAPS`, lihat laporan).
- Rute final (keputusan pemilik 29 Nov 2026): `/login`, `/register`, `/dashboard`, `/admin` di kedua bahasa. Nama lama (`/masuk`, `/akun`, …) tetap tercadang dan menghasilkan 404. Daftar lengkap: `docs/migration/05-app.md`.

## 3. Autentikasi dan otorisasi

- **Login:** Server Action `loginAction` memakai `signInWithPassword`. Cookie sesi ditulis server-side oleh `@supabase/ssr`.
  - Pesan galat generik: tidak membedakan email salah dan password salah. Status 429 dan 5xx punya pesan sendiri.
  - Validasi input dilakukan di server sebelum Auth dipanggil.
- **CSRF:** Next.js menolak Server Action lintas origin (Origin vs Host). Cookie Supabase `SameSite=Lax`.
- **`?next=`:** dibersihkan `safeNextPath`. Hanya path relatif yang diterima; `//host`, `/\host`, skema, `/api`, dan karakter kontrol ditolak.
- **Callback PKCE:** `/api/auth/callback`, untuk konfirmasi email, reset password, dan OAuth kelak. Nilai `code` tidak dicatat.
- **Admin:**
  - `requireAdmin` memanggil RPC `my_admin()`. Bukan admin menghasilkan 404.
  - Bila `mfa.needed`, isi admin tidak dirender. Izin dari DB juga kosong sampai sesi mencapai aal2.
  - Izin per halaman: `requireAdmin(locale, path, "perm.name")`.
- **Middleware:** menyegarkan sesi (`getUser`) dan memasang CSP bernonce. Tidak dipakai sebagai satu-satunya pengaman.

## 4. Logging

- Satu baris JSON per kejadian: `{ t, level, scope, event, ...fields }`. `event` berupa kode snake_case.
- Kunci bernama rahasia diganti `[disamarkan]`: password, token, secret, key, cookie, authorization, code, signature, otp, session, salt.
- Nilai yang tampak seperti JWT, kunci Supabase, atau kunci Midtrans juga disamarkan. Email diganti `[email]`. String dipotong 200 karakter.
- Error dicatat sebagai `{name, message}` tanpa stack. Data pribadi tidak dicatat; gunakan ID internal.
- Log ditulis ke stdout/stderr dan dibaca di dashboard Node.js Hostinger.

## 5. Inventaris environment variable

### Aplikasi Next.js (Hostinger Node.js app; nilai berbeda per lingkungan)

| Variabel | Dev | Staging | Production | Rahasia? |
| --- | --- | --- | --- | --- |
| `APP_ENV` | `development` | `staging` | `production` | Tidak |
| `NEXT_PUBLIC_SUPABASE_URL` | lokal / project dev | **project staging** | project production | Tidak (publik) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon dev | anon staging | anon production | Tidak (publik, dilindungi RLS) |
| `SUPABASE_PRODUCTION_REF` | opsional | **wajib** | opsional | Tidak |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | domain staging | `https://nusamora.com` | Tidak |
| `CSP_MODE` | `report-only` | `report-only` | `report-only` → `enforce` | Tidak |

`NEXT_PUBLIC_*` ditanam saat build, jadi mengubahnya berarti build ulang.

Pengaman staging (`SUPABASE_PRODUCTION_REF`):
- Saat `APP_ENV` bukan `production` dan URL Supabase menunjuk ref production, `publicEnv()` melempar galat sehingga tidak ada klien Supabase yang dibuat. `/api/health` membalas 503 dengan `config: staging_uses_production`.
- Staging yang tidak mengisi ref production juga ditolak (`production_ref_missing`).

### Supabase Edge Functions (`supabase secrets`, per project; tidak pernah di Next.js atau Git)

| Secret | Staging | Production | Catatan |
| --- | --- | --- | --- |
| `RATE_LIMIT_SALT` | nilai acak sendiri | nilai acak sendiri, **berbeda** | Lihat prosedur di bawah |
| `ALLOWED_ORIGINS` | lihat bagian 6 | lihat bagian 6 | Dipisah koma, tanpa garis miring akhir, tanpa wildcard |
| `MIDTRANS_SERVER_KEY`, `MIDTRANS_IS_PRODUCTION`, `MIDTRANS_SIGNATURE_KEY` | Sandbox | Production | Tidak diubah oleh Batch A maupun fondasi |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | otomatis | otomatis | Disediakan runtime Edge; jangan disalin ke tempat lain |

Prosedur `RATE_LIMIT_SALT` (jalankan oleh pemilik; nilai tidak pernah ditulis ke chat, log, atau Git):

```bash
# 48 byte acak = 64 karakter base64url (jauh di atas minimal 16 karakter yang diwajibkan guest-submit)
SALT=$(openssl rand -base64 48 | tr '+/' '-_' | tr -d '=\n')
supabase secrets set --project-ref <REF_STAGING> RATE_LIMIT_SALT="$SALT"; unset SALT
# ulangi dengan nilai BARU untuk production (jangan dipakai ulang)
supabase secrets list --project-ref <REF>   # hanya menampilkan digest, bukan nilai
```

Perilakunya:
- `guest-submit` menolak berjalan (503) bila salt kosong atau kurang dari 16 karakter. Tidak ada fallback.
- Fungsi lama (checkout, sync, webhook) masih memakai salt kosong bila secret tidak ada (gagal-buka demi ketersediaan pembayaran). Isi secret untuk menutup celah ini.
- Mengganti salt mereset semua penghitung rate limit (aman) dan tidak memengaruhi data.

## 6. ALLOWED_ORIGINS (audit origin aktual dari repo)

| Origin | Dipakai oleh | Lingkungan |
| --- | --- | --- |
| `https://nusamora.com` | domain production (2.657 rujukan di HTML/JS/sitemap) | Production |
| `https://dodgerblue-cod-965274.hostingersite.com` | domain sementara Hostinger di README (situs statis) | Staging lama (verifikasi apakah masih dipakai) |
| domain aplikasi Node.js staging di Hostinger | `next/`, branch staging | Staging (isi setelah aplikasi dibuat) |
| `http://localhost:3000` | pengembangan lokal Next.js | Development saja |

- `www.nusamora.com` tidak ditemukan di repo. Tambahkan hanya bila DNS-nya memang melayani situs.
- Tidak ada domain Vercel yang terbukti dipakai. `vercel.json` masih ada di repo, tetapi tidak ada bukti deployment Vercel, jadi jangan ditambahkan.
- Usulan:
  - Production: `ALLOWED_ORIGINS=https://nusamora.com`.
  - Staging: hanya domain staging, ditambah `http://localhost:3000` bila perlu uji lokal ke project staging.
- Konfigurasi production tidak diubah oleh pekerjaan ini.

## 7. Hostinger (verifikasi dokumentasi resmi, 29 Nov 2026)

| Pertanyaan | Jawaban |
| --- | --- |
| Node.js app tersedia? | Ya, di paket Business Web Hosting dan Cloud. Pemilik menyatakan menu Node.js ada (keputusan K3) |
| Versi Node | 18, 20, 22, 24. Next.js butuh 20 ke atas. **Pakai 22** (`next/.nvmrc`, `engines >=20.9`) |
| Build | `npm run build`, output `.next`, root directory `next`. Hostinger menerapkan `output: "standalone"` sendiri |
| Start | Otomatis (server mode). Lokal: `npm run start` = `node .next/standalone/server.js` |
| `next.config` | `.ts` didukung di Next 15. Harus mengekspor objek, bukan fungsi (`withNextIntl(config)` mengembalikan objek) |
| Middleware, Server Actions, ISR, image | Didukung di server mode |
| Env | Diisi di dashboard aplikasi Node.js |
| Reverse proxy / `.htaccess` | Aplikasi Node.js adalah website terpisah di hPanel, dan `.htaccess` situs lama tidak berlaku untuknya. Header keamanan dipasang oleh `next.config.ts` dan middleware |
| Aset statis | `public/` dan `.next/static` disajikan oleh server standalone (`postbuild` menyalinnya) |
| Proses | On-demand: berhenti saat sepi, mulai lagi pada permintaan berikutnya (ada cold start) |
| Rollback | Riwayat deployment di hPanel, atau `git revert` lalu push. Situs statis lama tetap utuh di hosting Apache sampai cutover yang disetujui |

Sumber:
- [Node.js overview](https://docs.hostinger.com/node.js/overview)
- [Next.js](https://docs.hostinger.com/node.js/overview-1/next)
- [Build settings](https://docs.hostinger.com/node.js/build-settings)
- [Versi Node](https://www.hostinger.com/support/how-to-select-the-node-js-version-for-your-application/)

Batas RAM, CPU, dan timeout per paket tidak tercantum di halaman tersebut. Periksa di dashboard.

**Staging:** aplikasi Node.js terpisah dari branch `rebuild/foundation` (atau branch staging khusus) dengan env berikut:
- `APP_ENV=staging`
- URL dan anon key project Supabase staging (secret `STAGING_SUPABASE_URL` dan `STAGING_ANON_KEY` yang sudah dipakai `staging.yml`)
- `SUPABASE_PRODUCTION_REF=<ref production>`

Lalu verifikasi `/api/health` membalas `"env":"staging","config":"ok"`.

## 8. Tes

| Jenis | Perintah | Isi |
| --- | --- | --- |
| Unit | `npm run test:unit` | Resolusi rute, segmen tercadang vs DB, `safeNextPath`, `mediaUrl`, logger, pemisahan env, penjaga keamanan statis |
| E2E | `npx playwright test` | Rute id/en, URL undangan lama, locale tidak valid, rute tercadang dan tabrakan slug, perlindungan dashboard/admin, login (generik, 429, validasi, anti open redirect), CSP bernonce, undangan + panel tamu |
| CI | `next-ci` | `npm ci`, versi aman, `npm audit`, cek pesan, unit, typecheck, build, standalone tanpa env, Playwright |

## 9. Belum termasuk fondasi (fase berikutnya)

Daftar, lupa/atur password (UI), halaman MFA, migrasi fitur (Fase 2–5), SSG halaman marketing (layout masih dinamis demi nonce CSP), CSP enforce, dan font self-host.
