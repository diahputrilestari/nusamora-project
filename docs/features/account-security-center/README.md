# Account & Security Center

Halaman akun pelanggan (`/akun#profil`) dan halaman akun admin (`/staff/keamanan`) memakai satu modul: `assets/account-center.js` + `assets/account-center.css`.

## Yang berfungsi (semuanya lewat Supabase Auth / RLS yang sudah ada)

| Fitur | Cara kerja |
|---|---|
| Header profil | Nama, email, status verifikasi (`email_confirmed_at`), paket/peran, tanggal bergabung, dan foto profil. |
| Foto profil | Dipilih dari perangkat (JPG/PNG/WebP, maks 8 MB), dipotong persegi 512x512 dan dijadikan JPEG di browser (metadata EXIF dibuang), lalu diunggah ke bucket privat `avatars/<user_id>/<waktu>.jpg`. `profiles.avatar_path` menyimpan path-nya; tampil lewat signed URL 1 jam. Hapus foto menghapus berkas lama. Bila kolom/bucket belum ada di server, tombol tidak ditampilkan (keterangan jujur). |
| Informasi Profil | Nama dan WhatsApp disimpan ke `profiles` (RLS: baris sendiri). Validasi inline, tombol nonaktif bila tidak ada perubahan. |
| Ganti email | `auth.updateUser({ email })`. Supabase mengirim tautan ke email lama dan baru; email berubah setelah dikonfirmasi. Status "menunggu konfirmasi" dibaca dari server; ada kirim ulang (`auth.resend`). |
| Ganti kata sandi | Kata sandi lama diverifikasi dengan klien sementara (`persistSession:false`, sesinya dicabut `scope:local`), lalu `auth.updateUser({ password })` (pelanggan) atau Edge Function `admin-password` (admin, kebijakan lebih ketat). Password tidak pernah masuk tabel aplikasi. |
| Keluar dari perangkat lain | `auth.signOut({ scope: "others" })`, dengan konfirmasi dua klik. |
| Preferensi notifikasi | Tabel `notif_preferences` (email/WhatsApp x pengumuman/pengingat langganan). Hanya notifikasi non-transaksional yang bisa dimatikan. |

## Migrasi (belum diterapkan ke production)

`backend/account-security-center.sql`: aditif dan idempoten. Menambah kolom `profiles.avatar_path` (CHECK: hanya boleh menunjuk folder milik sendiri), bucket privat `avatars` (1 MB, png/jpeg/webp) dengan RLS per folder pengguna, tabel `notif_preferences` (RLS baris sendiri) dan pemicu `BEFORE INSERT` pada `notif_outbox` yang menandai pesan `announcement` / `subscription_expiring` sebagai `skipped` bila pelanggan mematikan kanal itu. Fungsi notifikasi yang ada tidak diubah. Tes: `ops/tests/account-security-center.test.sql`.

Sampai migrasi diterapkan, bagian Preferensi Notifikasi menampilkan keterangan "belum aktif di server" (tanpa saklar). Terapkan lewat `production.yml` fase `migrate` (backup + reviewer wajib).

## Catatan keamanan

- Verifikasi password lama dilakukan di sisi klien lewat Supabase Auth; ini lapisan UX/pencegahan, bukan penegakan di server. Penegakan di server: aktifkan "Require current password when updating" di Supabase Auth bila tersedia di paket Anda.
- Kebijakan password admin tetap ditegakkan oleh `admin-password` + database.

## Tes

`python3 ops/tests/akun-profil.ui.test.py` (pelanggan), `ops/tests/admin-security.ui.test.js` (admin, jalankan sebagai CommonJS), `ops/tests/account-security-center.test.sql` (CI `security-batch-a`).
