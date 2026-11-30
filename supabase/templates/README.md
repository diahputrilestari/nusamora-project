# Template email Supabase Auth (NusaMora)

Dibangun oleh `ops/stack/build-email-templates.py` (jangan edit HTML langsung). Dipasang manual di
Supabase Dashboard -> Authentication -> Email Templates. Subjek ada di `subjects.json`.

| Berkas | Template di Dashboard |
|---|---|
| confirmation.html | Confirm signup |
| invite.html | Invite user |
| magic_link.html | Magic link |
| email_change.html | Change email address |
| recovery.html | Reset password |
| reauthentication.html | Reauthentication |

Catatan: tanpa Custom SMTP, Supabase hanya mengirim email ke anggota tim project (2 email/jam).
Production memakai SMTP Hostinger (pengirim `NusaMora`), diatur di Authentication -> Emails -> SMTP Settings.
