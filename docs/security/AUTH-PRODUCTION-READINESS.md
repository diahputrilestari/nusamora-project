# Kesiapan Auth production: account lockout, CAPTCHA, rate limit

Status per 30 Nov 2026. Disusun dari kode repo (`rebuild/app`), hasil staging #49, dan dokumentasi resmi Supabase/Cloudflare.
**Tidak ada yang diubah di Supabase production.** Plan, setelan Auth, dan secret production **belum diverifikasi** (tidak ada akses).

## 1. Ringkasan keputusan

| Pertanyaan | Jawaban |
|---|---|
| Apakah lockout per akun bisa dipasang di production? | Hanya bila organisasi Supabase production ada di plan **Team** atau **Enterprise**. Hook `Password Verification Attempt` (dan `MFA Verification Attempt`) tidak tersedia di Free/Pro. Kode hook sudah ada: `backend/security-schema.sql` (`hook_password_verification_attempt`, 5 gagal / 15 menit → tolak 15 menit), lulus di stack lokal. |
| Plan production saat ini? | **Free** — dikonfirmasi pemilik 30 Nov 2026; tetap Free sampai pemilik memutuskan lagi. |
| Bisakah lockout dibuat di aplikasi tanpa upgrade? | Bisa untuk jalur aplikasi, **tetapi tidak melindungi panggilan langsung** ke `https://<ref>.supabase.co/auth/v1/token` dengan anon/publishable key (key itu publik). Jadi bukan pengganti hook. |
| Rekomendasi | **Pro** (minimum production) + CAPTCHA Turnstile kunci sungguhan + perbaikan IP forwarding + batas per-email di aplikasi + kebijakan sandi + perlindungan sandi bocor + MFA admin (sudah) + pemantauan. Terima risiko tanpa lockout per akun secara tertulis; tinjau Team bila ada serangan teramati, kebutuhan kepatuhan, atau pendapatan membenarkan. Detail di bagian 6. |

## 1a. Keputusan pemilik (30 Nov 2026): production tetap di plan Free

Konsekuensi yang berlaku selama plan Free:
- **Tidak ada lockout per akun** (hook hanya Team/Enterprise) dan **tidak ada perlindungan sandi bocor** (Pro ke atas). Risiko A1 diterima pemilik sampai keputusan berikutnya.
- **Proyek dijeda setelah 7 hari tanpa aktivitas.** Sebelum ada trafik rutin, production bisa berhenti melayani sampai di-resume manual.
- **Tidak ada backup harian bawaan.** Satu-satunya backup adalah skrip `ops/backup/*` (terenkripsi, terbukti di staging), yang **belum terjadwal** (NUSA-007).

Kontrol yang tetap tersedia di Free dan menjadi baseline wajib sebelum Next melayani login production:
1. CAPTCHA Turnstile kunci sungguhan (terbukti bekerja di staging plan Free), setelah butir 4.1–4.3 selesai.
2. Batas per-IP Auth (dashboard → Rate Limits) dengan IP pengguna yang benar (butir 4.1). `Sb-Forwarded-For` mensyaratkan secret API key; **ketersediaannya di Free harus diverifikasi di staging**, bila tidak tersedia pakai alternatif login dari browser.
3. Batas per-email di aplikasi (`rl_hit`) + peringatan `security_events` (butir 4.4).
4. Panjang minimum sandi ≥ 10 di dashboard dan di form (butir 4.5) sebagai pengganti cek sandi bocor.
5. MFA wajib admin (sudah aktif).
6. Backup terjadwal dengan skrip repo (butuh persetujuan: jadwal, lokasi penyimpanan arsip terenkripsi, pemegang passphrase).

## 2. Temuan audit (kode + staging)

| # | Temuan | Dampak | Sumber |
|---|---|---|---|
| A1 | Lockout per akun **tidak ada** di staging (6 sandi salah lalu sandi benar diterima). | Tebak sandi bertarget per akun hanya dibatasi per IP. | staging #49 `authlimits` bagian 1–3 |
| A2 | Login & registrasi Next lewat **Server Action** (`next/src/features/auth/actions.ts`), sehingga Supabase Auth melihat **IP server Hostinger**. Batas per-IP Auth (sign-in teramati diblokir setelah ±23 permintaan/5 mnt di staging) berlaku untuk **semua pengguna sekaligus**. | **Satu penyerang bisa memblokir login semua pengguna** (DoS) dengan ±30 login salah; sebaliknya batas per-IP tidak membedakan penyerang. Wajib diperbaiki sebelum Next menjadi production, berapa pun plan-nya. | kode + dokumen Supabase "Rate limits → IP address forwarding" |
| A3 | Form login/registrasi Next **tidak mengirim token CAPTCHA**; `auth.js` vanilla juga tidak (NUSA-019). | Menyalakan CAPTCHA production sekarang = login/registrasi rusak untuk semua pengguna. | `grep captcha` kosong di `next/src` dan `assets/` |
| A4 | CSP Next belum mengizinkan Turnstile (`script-src`/`frame-src` tanpa `https://challenges.cloudflare.com`). | Widget terblokir saat CSP di-enforce. | `next/src/lib/security/csp.ts` |
| A5 | CAPTCHA staging memakai **secret uji** Cloudflare (token dummy diterima). | Benar untuk uji, tetapi production tidak boleh memakai konfigurasi yang sama. | staging #48/#49 `captcha-probe` |
| A6 | Login menerima sandi ≥ 6 karakter, registrasi mensyaratkan ≥ 8. Setelan minimum sandi di dashboard production belum diverifikasi. | Kebijakan sandi tidak konsisten. | `actions.ts` |
| A7 | Admin wajib MFA (aal2) dan terbukti di staging (51/51). | Akun admin tetap aman walau sandinya tertebak. | staging #49 `mfa` |

## 3. Perbandingan opsi

| | **Team** ($599/org/bulan + pemakaian) | **Pro** ($25/org/bulan + compute) + kontrol pengganti | Free |
|---|---|---|---|
| Lockout per akun yang berlaku juga untuk panggilan API langsung | **Ya** (hook di dalam Supabase Auth; kode siap) | Tidak | Tidak |
| Batas MFA per faktor (hook MFA) | Ya | Tidak (hanya batas per-IP bawaan) | Tidak |
| CAPTCHA Auth (Turnstile/hCaptcha) — ditegakkan Supabase untuk sign-in, sign-up, reset, termasuk panggilan langsung | Ya | Ya | Ya |
| Perlindungan sandi bocor (HaveIBeenPwned) | Ya | **Ya** (Pro ke atas) | Tidak |
| Proyek tidak dijeda saat tidak aktif; backup harian | Ya (backup 14 hari) | Ya | **Tidak** (dijeda setelah 7 hari tidak aktif) |
| Retensi log | 28 hari | 7 hari | lebih pendek (cek halaman harga) |
| Biaya tambahan per bulan dibanding Pro | ±$574 | — | — |

Catatan biaya: harga per organisasi. Compute per proyek ditagih terpisah; kredit compute $10 menutup satu proyek Micro. Contoh resmi: organisasi Pro dengan 2 proyek Micro = $35/bulan. Bila staging ditempatkan di organisasi yang sama, staging ikut dibayar; staging dapat tetap di organisasi Free terpisah.

**Free tidak layak untuk production** apa pun keputusan lockout-nya: proyek dijeda saat tidak aktif dan tidak ada backup harian.

### Mengapa "lockout di aplikasi" tidak cukup sendirian
Kunci anon/publishable ada di browser. Penyerang dapat memanggil `POST /auth/v1/token?grant_type=password` langsung, melewati Next. Batas per-email di Next (`rl_hit`) hanya melindungi jalur aplikasi dan tetap berguna sebagai lapisan tambahan serta sumber peringatan, tetapi tidak mengunci akun terhadap panggilan langsung. Yang tetap berlaku untuk panggilan langsung tanpa Team: CAPTCHA, batas per-IP Supabase, perlindungan sandi bocor, panjang minimum sandi, dan MFA.

### Opsi eksperimen (belum terbukti, jangan diandalkan)
Memaksa semua login lewat server dengan kunci secret sehingga kontrol aplikasi berlaku untuk semua login. Ini bergantung pada perilaku Supabase Auth terhadap CAPTCHA untuk permintaan berkunci secret yang **belum diverifikasi**. Hanya boleh dipertimbangkan setelah diuji di staging.

## 4. Perubahan yang dibutuhkan sebelum CAPTCHA production dinyalakan

> **Status 30 Nov 2026 (commit `12eb6a5c`, `fe821173`, next-ci hijau 90/90):** butir 4.1 (alternatif browser), 4.2 (Next), 4.3 dan 4.5 **selesai di kode**.
> Login, registrasi, lupa sandi dan atur sandi baru kini dipanggil dari browser (`@supabase/ssr` browser client):
> batas per-IP Supabase Auth memakai IP pengguna, bukan IP server Hostinger, sehingga tidak ada DoS bersama dan secret
> API key tidak dibutuhkan. Widget Turnstile (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`) mengirim `captchaToken`. CSP
> mengizinkan `challenges.cloudflare.com` (script/connect/frame) tanpa `unsafe-inline`. Sandi minimum 10 di form.
> Butir 4.4 (`rl_hit` per-email) **tidak berlaku lagi** karena login tidak melewati server Next; perlindungan per-akun
> pada plan Free = CAPTCHA + batas per-IP + MFA admin (risiko diterima, lihat 1a). Situs vanilla `auth.js` tidak diberi
> widget: situs vanilla hanya cadangan dan dimatikan setelah Next lulus smoke test production; jangan nyalakan CAPTCHA
> production selama login vanilla masih melayani pengguna. Butir 4.6 (uji staging dengan widget sungguhan) menunggu
> deployment staging Next di domain staging.

1. **IP forwarding untuk login dari server (A2).** Supabase Auth memakai header `Sb-Forwarded-For` berisi IP pengguna **hanya bila permintaan memakai secret API key** (`sb_secret_…`); publishable key dan anon/service_role lama tidak didukung untuk ini. Butuh: secret key di env server Next saja (bukan `NEXT_PUBLIC_*`, dibatasi satu berkas oleh uji `security-guard`), dan sumber IP pengguna yang tepercaya di Hostinger (header proxy Hostinger/Cloudflare — **harus diverifikasi**; `X-Forwarded-For` mentah bisa dipalsukan klien). Alternatif: pindahkan `signInWithPassword` ke klien browser (`@supabase/ssr` browser client), sehingga IP pengguna terlihat langsung dan token CAPTCHA mengalir alami.
2. **Widget Turnstile** di login, registrasi, lupa sandi (Next) dan di `auth.js` vanilla selama situs vanilla masih melayani login; token dikirim sebagai `options.captchaToken`.
3. **CSP**: tambahkan `https://challenges.cloudflare.com` ke `script-src` dan `frame-src`.
4. **Batas per-email di Server Action** (`rl_hit`, kunci = hash email) sebagai lapisan tambahan + `security_events` untuk peringatan.
5. Samakan minimum sandi login/registrasi dengan setelan dashboard (rekomendasi ≥ 10, ditambah perlindungan sandi bocor di Pro).
6. Uji ulang di staging (`verify`, `captcha`) dengan widget sungguhan di domain staging.

## 5. Cloudflare Turnstile production: konfigurasi dan secret

| Item | Nilai | Di mana disimpan | Rahasia? |
|---|---|---|---|
| Widget production | Domain: `nusamora.com`, `www.nusamora.com` (tanpa domain staging/pratinjau) | Dashboard Cloudflare → Turnstile | — |
| Site key production | dari widget di atas | env Hostinger `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (dan konfigurasi `auth.js` bila vanilla masih aktif) | Tidak (publik) |
| Secret key production | dari widget di atas | **Hanya** Supabase production → Authentication → Bot and Abuse Protection → CAPTCHA (provider Turnstile) | **Ya** — tidak di GitHub, tidak di Hostinger, tidak di repo |
| Widget staging | Domain staging saja, **terpisah** dari production | Cloudflare | — |
| Site/secret staging | Saat ini kunci uji Cloudflare (dummy diterima); untuk uji widget sungguhan pakai widget staging | Supabase staging / env Hostinger staging | secret: Ya |
| Secret API key Next (bila opsi 4.1 dipakai) | `sb_secret_…` production | env server Hostinger, mis. `SUPABASE_SECRET_KEY`; tidak pernah `NEXT_PUBLIC_*` | **Ya** |

Aturan: jangan pernah memakai secret uji Cloudflare di production (token dummy akan diterima dan CAPTCHA tidak berarti). Widget production tidak boleh mencantumkan domain pratinjau, karena siapa pun yang bisa membuat situs di domain tercantum dapat menghasilkan token sah.

## 6. Rekomendasi akhir

**Pilih Pro untuk production** (wajib minimal karena tidak dijeda dan punya backup harian) dan terapkan kontrol pengganti di bagian 4. Terima risiko tanpa lockout per akun dengan alasan tertulis:
- Pelanggan belum ada; nilai yang dilindungi saat ini rendah, sementara Team menambah ±$574/bulan.
- Serangan otomatis massal (credential stuffing) dihadang CAPTCHA + perlindungan sandi bocor + batas per-IP, yang semuanya ditegakkan Supabase untuk panggilan langsung.
- Akun admin (dampak tertinggi) dilindungi MFA wajib.

**Konsekuensi keamanan yang diterima:** penebakan sandi bertarget yang lambat terhadap satu akun pelanggan, dari banyak IP, dengan memecahkan CAPTCHA per percobaan, tidak dihentikan oleh penguncian akun. Mitigasi: sandi minimum panjang + cek sandi bocor + peringatan dari log Auth; tawarkan MFA opsional untuk pelanggan.

**Pemicu upgrade ke Team:** serangan tebak sandi teramati di log; kebutuhan kepatuhan (SOC 2/ISO); pendapatan bulanan membuat $599 proporsional; atau pelanggan korporat yang mensyaratkan lockout.

**Jangan menyalakan CAPTCHA production** sebelum bagian 4 butir 1–3 selesai dan lulus di staging; urutan aman: kode → staging → aktifkan CAPTCHA production bersamaan dengan rilis frontend yang mengirim token.

## 7. Prosedur uji production (tanpa transaksi, tanpa mengubah data pelanggan)

Dijalankan pemilik/atas persetujuan pemilik, dari runner atau mesin yang **bukan** server Hostinger (agar batas per-IP tidak memblokir pengguna), sebaiknya sebelum peluncuran atau di jam sepi.

**A. CAPTCHA (tidak membuat akun; email acak yang tidak ada):**
1. `POST /auth/v1/token?grant_type=password` tanpa `captcha_token` → harus ditolak dengan galat captcha.
2. Dengan token dummy uji Cloudflare `XXXX.DUMMY.TOKEN.XXXX` → **harus tetap ditolak** (membuktikan secret production sungguhan, bukan secret uji).
3. Dari situs production dengan widget asli dan email acak → galat "kredensial salah" (bukan captcha): widget dan secret cocok.
4. Ulangi 1–2 untuk `/auth/v1/signup` dan `/auth/v1/recover` dengan email acak di domain yang tidak menerima surat: sign-up yang lolos captcha **akan membuat akun** — karena itu signup hanya diuji untuk penolakan (langkah 1–2), bukan untuk keberhasilan.

**B. Batas per-IP:** kirim login salah berurutan dengan email acak dari satu IP uji sampai 429; catat ambang. Satu-satunya efek: IP uji terblokir sementara (token bucket). Jangan lakukan melalui situs (lihat A2).

**C. Lockout per akun (hanya bila Team aktif dan hook dipasang):**
1. Pemilik membuat satu akun QA khusus (mis. `qa-lockout@<domain milik NusaMora>`) — satu-satunya data yang dibuat; bukan data pelanggan.
2. 5 sandi salah → sandi benar ditolak; `security_events` mencatat `login_lockout`.
3. Tunggu 15 menit → sandi benar berhasil.
4. Hapus akun QA; pastikan tidak ada sisa di `auth.users` dan `profiles`.

Uji A/B memakai email yang tidak ada sehingga tidak ada baris pelanggan yang tersentuh; satu-satunya jejak adalah log Auth dan (bila ada) `security_events`.

## 8. Tindakan pemilik (butuh persetujuan; belum dilakukan)
1. ~~Cek plan production~~ → **Free** (30 Nov 2026).
2. Keputusan plan ditunda pemilik; rekomendasi tetap Pro + kontrol pengganti (bagian 6) saat siap.
3. Setujui pekerjaan kode bagian 4 (IP forwarding, widget Turnstile, CSP, batas per-email).
4. Buat widget Turnstile production dan staging terpisah; simpan secret production hanya di dashboard Supabase production.
5. Verifikasi di dashboard production: Rate Limits, panjang minimum sandi, perlindungan sandi bocor (Pro), SMTP kustom.
