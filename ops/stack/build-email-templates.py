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

# ---------------------------------------------------------------------------------------------------------------------
# Template premium (konfirmasi pendaftaran). Minimalis: ivory di luar, kartu putih, aksen lavender/ungu, judul serif.
# Kompatibilitas: tabel + atribut bgcolor/width, gaya inline, tombol HTML murni (+ VML untuk Outlook Windows) sehingga
# tetap tampil & dapat diklik tanpa gambar; font Google hanya peningkatan (Apple Mail/iOS), cadangan Georgia & sans
# sistem; media query hanya merapikan padding di layar sempit (tata letak tetap cair tanpa media query).
# Sengaja TIDAK memakai nama dari metadata pendaftaran ({{ .Data.* }}): nilai itu diketik bebas oleh pendaftar dan
# bisa disalahgunakan untuk menyisipkan teks/tautan ke kotak masuk orang lain atas nama NusaMora.
IVORY, WHITE, SOFT, DEEP = "#fbf6ee", "#ffffff", "#f6f0fd", "#4a2386"
SERIF = "'Playfair Display',Georgia,'Times New Roman',Times,serif"
SANS = "'Plus Jakarta Sans','Segoe UI',Roboto,'Helvetica Neue',Helvetica,Arial,sans-serif"
MONO = "'SFMono-Regular',Menlo,Consolas,'Liberation Mono',monospace"


def btn_premium(url_var, label):
    return (
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto">\n'
        f'<tr><td align="center" bgcolor="{ACC}" style="border-radius:999px;background:{ACC}">\n'
        f'<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="{url_var}" '
        f'style="height:52px;v-text-anchor:middle;width:280px" arcsize="50%" stroke="f" fillcolor="{ACC}"><w:anchorlock/>'
        f'<center style="color:#ffffff;font-family:Arial,sans-serif;font-size:16px;font-weight:bold">{label}</center></v:roundrect><![endif]-->\n'
        f'<!--[if !mso]><!--><a href="{url_var}" target="_blank" class="nm-btn" style="display:inline-block;padding:16px 40px;font-family:{SANS};'
        f'font-size:16px;line-height:20px;font-weight:700;letter-spacing:.2px;color:#ffffff;text-decoration:none;border-radius:999px;'
        f'border:1px solid {DEEP};background:{ACC}">{label}</a><!--<![endif]-->\n'
        '</td></tr></table>'
    )


def page_premium(preheader, title, eyebrow, body):
    filler = "&#8203;&#847;&zwnj;&nbsp;" * 6
    return f"""<!DOCTYPE html>
<html lang="id" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting"><meta name="format-detection" content="telephone=no,address=no,email=no,date=no">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>{html.escape(title)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<!--[if !mso]><!--><link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600&amp;family=Plus+Jakarta+Sans:wght@400;600;700&amp;display=swap" rel="stylesheet"><!--<![endif]-->
<style>
body,table,td,a{{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}} table,td{{mso-table-lspace:0;mso-table-rspace:0}} img{{-ms-interpolation-mode:bicubic;border:0;outline:none;text-decoration:none}}
a[x-apple-data-detectors]{{color:inherit!important;text-decoration:none!important}} u+#body a{{color:inherit;text-decoration:none}}
.nm-btn:hover{{background:{DEEP}!important}}
@media only screen and (max-width:600px){{.nm-wrap{{padding:20px 12px!important}} .nm-card{{padding:32px 22px 28px!important}} .nm-h1{{font-size:25px!important;line-height:33px!important}} .nm-btn{{display:block!important;padding:16px 20px!important}} .nm-foot{{padding:24px 8px 0!important}}}}
</style></head>
<body id="body" style="margin:0;padding:0;width:100%;background:{IVORY}">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">{preheader}{filler}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{IVORY}" style="background:{IVORY}"><tr><td align="center" class="nm-wrap" style="padding:40px 16px">
<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;margin:0 auto">
<tr><td align="center" style="padding:0 0 26px"><a href="https://nusamora.com" target="_blank" style="text-decoration:none"><img src="https://nusamora.com/assets/logo-nusamora.png" width="132" alt="NusaMora" style="display:block;width:132px;max-width:132px;height:auto;border:0;font-family:{SERIF};font-size:26px;line-height:32px;font-weight:600;color:{DEEP}"></a></td></tr>
<tr><td bgcolor="{WHITE}" class="nm-card" style="background:{WHITE};border:1px solid {LINE};border-radius:20px;padding:44px 44px 36px;font-family:{SANS};color:{INK}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td align="center" style="padding:0 0 14px"><span style="display:inline-block;padding:6px 14px;border-radius:999px;background:{SOFT};border:1px solid {LINE};font-family:{SANS};font-size:12px;line-height:16px;font-weight:600;letter-spacing:1.2px;text-transform:uppercase;color:{ACC}">{eyebrow}</span></td></tr>
<tr><td align="center" class="nm-h1" style="padding:0 0 18px;font-family:{SERIF};font-size:29px;line-height:38px;font-weight:600;color:{INK}">{title}</td></tr>
<tr><td align="center" style="padding:0 0 24px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="48" height="2" bgcolor="{LINE}" style="width:48px;height:2px;font-size:0;line-height:0;background:{LINE}">&nbsp;</td></tr></table></td></tr>
{body}
</table>
</td></tr>
<tr><td align="center" class="nm-foot" style="padding:28px 16px 0;font-family:{SANS};color:{MUTE}">
<p style="margin:0 0 4px;font-family:{SERIF};font-size:16px;line-height:22px;font-weight:600;color:{INK}">NusaMora</p>
<p style="margin:0 0 14px;font-size:13px;line-height:20px;color:{MUTE}">Undangan digital bernuansa Nusantara</p>
<p style="margin:0 0 16px;font-size:13px;line-height:24px">
<a href="https://nusamora.com" target="_blank" style="color:{ACC};text-decoration:none;font-weight:600">nusamora.com</a><span style="color:{LINE}">&nbsp;&nbsp;|&nbsp;&nbsp;</span><a href="https://nusamora.com/bantuan" target="_blank" style="color:{ACC};text-decoration:none;font-weight:600">Pusat Bantuan</a><br><a href="https://wa.me/6285819544948" target="_blank" style="color:{ACC};text-decoration:none;font-weight:600;white-space:nowrap">WhatsApp +62&nbsp;858&#8209;1954&#8209;4948</a></p>
<p style="margin:0;font-size:12px;line-height:19px;color:{MUTE}">Email ini dikirim ke <span style="color:{INK}">{{{{ .Email }}}}</span> karena alamat tersebut digunakan untuk mendaftar di NusaMora.<br>Email otomatis &mdash; untuk pertanyaan, hubungi kami lewat Pusat Bantuan atau WhatsApp.</p>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>
"""


def confirmation_premium():
    c = "{{ .ConfirmationURL }}"

    def row(text, color=INK, size=16, lh=26, pad="0 0 14px"):
        return f'<tr><td align="center" style="padding:{pad};font-family:{SANS};font-size:{size}px;line-height:{lh}px;color:{color}">{text}</td></tr>\n'

    body = (
        row("Halo, selamat datang di NusaMora.", INK, 17, 26)
        + row(f'Terima kasih telah mempercayakan momen istimewa Anda kepada kami. Tinggal satu langkah lagi: verifikasi <b style="color:{INK}">{{{{ .Email }}}}</b> agar akun Anda aktif dan terlindungi.', MUTE, 16, 26, "0 0 30px")
        + f'<tr><td align="center" style="padding:0 0 30px">{btn_premium(c, "Verifikasi alamat email")}</td></tr>\n'
        + row("Setelah terverifikasi, Anda dapat langsung memilih tema dan mulai merangkai undangan digital yang berkesan untuk orang-orang tersayang.", MUTE, 15, 24, "0 0 30px")
        + f'<tr><td style="padding:0 0 26px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="{SOFT}" style="background:{SOFT};border:1px solid {LINE};border-radius:14px;padding:18px 20px">\n'
        + f'<p style="margin:0 0 4px;font-family:{SANS};font-size:13px;line-height:20px;font-weight:700;color:{INK}">Tombol tidak berfungsi?</p>\n'
        + f'<p style="margin:0 0 10px;font-family:{SANS};font-size:13px;line-height:20px;color:{MUTE}">Salin dan tempel tautan berikut ke browser Anda:</p>\n'
        + f'<p style="margin:0;font-family:{MONO};font-size:12px;line-height:19px;word-break:break-all;overflow-wrap:anywhere"><a href="{c}" target="_blank" style="color:{ACC};text-decoration:underline">{c}</a></p>\n'
        + '</td></tr></table></td></tr>\n'
        + f'<tr><td style="border-top:1px solid {LINE};padding:22px 0 0;font-family:{SANS};font-size:13px;line-height:21px;color:{MUTE}">\n'
        + f'<p style="margin:0 0 8px"><b style="color:{INK}">Demi keamanan akun Anda,</b> tautan ini hanya dapat digunakan sekali dan berlaku untuk waktu terbatas.</p>\n'
        + '<p style="margin:0 0 8px">NusaMora tidak pernah meminta kata sandi atau kode verifikasi Anda melalui email, telepon, maupun WhatsApp.</p>\n'
        + '<p style="margin:0">Tidak merasa mendaftar di NusaMora? Abaikan saja email ini &mdash; akun tidak akan diaktifkan tanpa verifikasi.</p>\n'
        + '</td></tr>'
    )
    return page_premium("Satu langkah lagi: verifikasi email Anda untuk mengaktifkan akun NusaMora.", "Verifikasi email Anda", "Selamat datang", body)


P = lambda t: f'<p style="margin:0 0 12px;font-size:15px;line-height:24px;color:{INK}">{t}</p>'
IGN = "Jika Anda tidak merasa melakukan permintaan ini, abaikan saja email ini &mdash; akun Anda tetap aman. Demi keamanan, jangan teruskan email ini kepada siapa pun."
T = {
 "confirmation": ("Satu langkah lagi: verifikasi email Anda di NusaMora", confirmation_premium()),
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
