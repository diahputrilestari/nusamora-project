// Prasyarat fase verify: deteksi apakah Auth mewajibkan CAPTCHA dan, bila ya, apakah CAPTCHA_TOKEN diterima.
// Tidak membuat akun: memakai email acak yang tidak ada (galat yang diharapkan = kredensial salah, bukan captcha).
import { check, info, finish, mk, CAPTCHA_TOKEN } from "./lib.mjs";
const email = `tidak-ada.${Date.now().toString(36)}@uji.nusamora.test`, password = "bukan-sandi-" + Math.random().toString(36).slice(2);
const isCap = (e) => !!e && /captcha/i.test(e.message || "");
const noTok = await mk().auth.signInWithPassword({ email, password });
const wajib = isCap(noTok.error);
info("CAPTCHA Auth", { wajib, tokenDisiapkan: !!CAPTCHA_TOKEN });
// Opsional (CI): CAPTCHA_EXPECT=on|off memastikan keadaan CAPTCHA memang seperti yang dikonfigurasi (kontrol negatif).
if (process.env.CAPTCHA_EXPECT) check(`keadaan CAPTCHA sesuai harapan (${process.env.CAPTCHA_EXPECT})`, wajib === (process.env.CAPTCHA_EXPECT === "on"), noTok.error?.message);
if (wajib) {
  check("CAPTCHA_TOKEN tersedia untuk lingkungan yang mewajibkan CAPTCHA", !!CAPTCHA_TOKEN, "CAPTCHA_TOKEN kosong");
  const withTok = await mk().auth.signInWithPassword({ email, password, options: { captchaToken: CAPTCHA_TOKEN } });
  check("token CAPTCHA diterima Auth (galat berikutnya bukan captcha)", !isCap(withTok.error),
    "Token uji ditolak: proyek memakai SECRET Turnstile sungguhan. Untuk fase verify, matikan CAPTCHA (Authentication > Attack Protection) atau pasang secret uji Cloudflare 1x0000000000000000000000000000000AA, lalu ulangi");
  check("tanpa kredensial yang benar login tetap ditolak", !!withTok.error, "login akun yang tidak ada berhasil?!");
} else check("CAPTCHA tidak diwajibkan: permintaan tanpa token sampai ke pemeriksaan kredensial", !!noTok.error && !isCap(noTok.error), noTok.error?.message);
finish();
