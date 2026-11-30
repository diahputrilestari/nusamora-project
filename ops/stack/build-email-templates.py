#!/usr/bin/env python3
"""Membangun template email Supabase Auth bermerek NusaMora -> supabase/templates/*.html.
Tempel isi tiap berkas ke Dashboard -> Authentication -> Email Templates (subjek ada di SUBJECTS / README)."""
import html, json, pathlib
OUT = pathlib.Path(__file__).resolve().parents[2] / "supabase" / "templates"
INK, MUTE, ACC, BG, LINE = "#241046", "#5a4f73", "#6a34b6", "#f5f0fc", "#e4d9f6"
FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

def btn(url_var, label):
    return f'''<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 8px"><tr><td align="center" bgcolor="{ACC}" style="border-radius:10px">
<a href="{url_var}" target="_blank" style="display:inline-block;padding:14px 30px;font-family:{FONT};font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px">{label}</a></td></tr></table>
<p style="margin:16px 0 0;font-size:13px;line-height:20px;color:{MUTE}">Tombol tidak berfungsi? Salin tautan ini ke browser:<br><a href="{url_var}" style="color:{ACC};word-break:break-all">{url_var}</a></p>'''

def code(var):
    return f'''<div style="margin:24px 0 8px;padding:18px;background:{BG};border:1px solid {LINE};border-radius:10px;text-align:center;font-family:'SFMono-Regular',Consolas,monospace;font-size:30px;letter-spacing:8px;font-weight:700;color:{INK}">{var}</div>'''

def page(preheader, title, body, note):
    return f'''<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>{html.escape(title)}</title></head>
<body style="margin:0;padding:0;background:{BG}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">{preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{BG}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
<tr><td align="center" style="padding:0 0 22px"><a href="https://nusamora.com" target="_blank"><img src="https://nusamora.com/assets/logo-nusamora.png" width="150" height="73" alt="NusaMora" style="display:block;border:0;width:150px;height:auto"></a></td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid {LINE};border-radius:16px;padding:36px 36px 32px;font-family:{FONT};color:{INK}">
<h1 style="margin:0 0 14px;font-size:22px;line-height:30px;font-weight:700;color:{INK}">{title}</h1>
{body}
<hr style="border:0;border-top:1px solid {LINE};margin:28px 0 18px">
<p style="margin:0;font-size:13px;line-height:20px;color:{MUTE}">{note}</p>
</td></tr>
<tr><td align="center" style="padding:22px 12px 0;font-family:{FONT};font-size:12px;line-height:19px;color:{MUTE}">
NusaMora &middot; Undangan digital bernuansa Nusantara<br>
<a href="https://nusamora.com" style="color:{ACC};text-decoration:none">nusamora.com</a> &middot; <a href="https://nusamora.com/bantuan" style="color:{ACC};text-decoration:none">Pusat bantuan</a> &middot; <a href="https://wa.me/6285819544948" style="color:{ACC};text-decoration:none">WhatsApp</a><br>
Email otomatis &mdash; mohon tidak membalas email ini.
</td></tr></table></td></tr></table></body></html>
'''

P = lambda t: f'<p style="margin:0 0 12px;font-size:15px;line-height:24px;color:{INK}">{t}</p>'
IGN = "Jika Anda tidak merasa melakukan permintaan ini, abaikan saja email ini &mdash; akun Anda tetap aman. Demi keamanan, jangan teruskan email ini kepada siapa pun."
T = {
 "confirmation": ("Konfirmasi email Anda untuk NusaMora",
   page("Satu langkah lagi untuk mengaktifkan akun NusaMora Anda.", "Konfirmasi alamat email Anda",
     P("Halo,") + P("Terima kasih telah mendaftar di <b>NusaMora</b>. Klik tombol di bawah untuk mengonfirmasi <b>{{ .Email }}</b> dan mulai membuat undangan digital Anda.")
     + btn("{{ .ConfirmationURL }}", "Konfirmasi email") , "Tautan ini hanya dapat digunakan sekali dan berlaku untuk waktu terbatas. " + "Jika Anda tidak mendaftar di NusaMora, abaikan email ini.")),
 "recovery": ("Atur ulang kata sandi NusaMora",
   page("Permintaan atur ulang kata sandi akun NusaMora Anda.", "Atur ulang kata sandi",
     P("Halo,") + P("Kami menerima permintaan untuk mengatur ulang kata sandi akun NusaMora <b>{{ .Email }}</b>. Klik tombol di bawah untuk membuat kata sandi baru.")
     + btn("{{ .ConfirmationURL }}", "Buat kata sandi baru"), "Tautan ini hanya dapat digunakan sekali dan berlaku untuk waktu terbatas. " + IGN)),
 "magic_link": ("Tautan masuk ke NusaMora",
   page("Tautan sekali pakai untuk masuk ke akun NusaMora Anda.", "Masuk ke NusaMora",
     P("Halo,") + P("Klik tombol di bawah untuk masuk ke akun NusaMora <b>{{ .Email }}</b> tanpa kata sandi.")
     + btn("{{ .ConfirmationURL }}", "Masuk sekarang"), "Tautan ini hanya dapat digunakan sekali dan berlaku untuk waktu terbatas. " + IGN)),
 "email_change": ("Konfirmasi perubahan email NusaMora",
   page("Konfirmasi perubahan alamat email akun NusaMora Anda.", "Konfirmasi perubahan email",
     P("Halo,") + P("Ada permintaan untuk mengubah email akun NusaMora dari <b>{{ .Email }}</b> menjadi <b>{{ .NewEmail }}</b>. Klik tombol di bawah untuk mengonfirmasi.")
     + btn("{{ .ConfirmationURL }}", "Konfirmasi perubahan"), "Jika Anda tidak meminta perubahan ini, jangan klik tombol di atas dan segera ganti kata sandi akun Anda.")),
 "invite": ("Anda diundang ke NusaMora",
   page("Anda mendapat undangan untuk bergabung di NusaMora.", "Anda diundang ke NusaMora",
     P("Halo,") + P("Anda diundang untuk membuat akun di <b>NusaMora</b> dengan email <b>{{ .Email }}</b>. Klik tombol di bawah untuk menerima undangan dan mengatur akun Anda.")
     + btn("{{ .ConfirmationURL }}", "Terima undangan"), "Tautan ini berlaku untuk waktu terbatas. Jika Anda tidak mengenal undangan ini, abaikan email ini.")),
 "reauthentication": ("Kode verifikasi NusaMora",
   page("Kode verifikasi untuk tindakan di akun NusaMora Anda.", "Kode verifikasi Anda",
     P("Halo,") + P("Masukkan kode berikut untuk melanjutkan tindakan di akun NusaMora Anda:") + code("{{ .Token }}"),
     "Kode ini berlaku untuk waktu terbatas. Tim NusaMora tidak pernah meminta kode ini lewat telepon, chat, atau email. " + IGN)),
}
OUT.mkdir(parents=True, exist_ok=True)
for k, (subj, body) in T.items():
    (OUT / f"{k}.html").write_text(body, encoding="utf-8")
(OUT / "subjects.json").write_text(json.dumps({k: v[0] for k, v in T.items()}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("\n".join(f"{k}: {v[0]}" for k, v in T.items()))
