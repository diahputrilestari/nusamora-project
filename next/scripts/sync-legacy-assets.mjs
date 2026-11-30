// Menyalin aset statis yang SUDAH JADI dan teruji dari situs vanilla ke `public/` agar disajikan oleh Next:
//   ../assets            -> mesin undangan 2D (core + tema), gambar, vendor three/gsap untuk build 3D, dekor live
//   ../assets-signature  -> 14 build undangan 3D Signature (generated; TIDAK diedit, hanya disalin)
//   ../live              -> venue Luxe Live Guest
// Berkas ini berjalan sebagai `prebuild`. `public/assets/config.js` TIDAK disalin dari vanilla (berisi URL project
// production yang tertanam), melainkan DIBUAT dari env build (NEXT_PUBLIC_*) sehingga staging memakai project staging.
// Gagal keras bila sumber tidak ada: lebih baik build gagal daripada situs tampil tanpa undangan.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, sep } from "node:path";

const SRC = process.env.LEGACY_ASSETS_ROOT ?? "..";
const DIRS = ["assets", "assets-signature", "live"];
// Tidak ikut disajikan: dokumentasi, source map, config vanilla (diganti versi env di bawah), dan modul .mjs.
// .mjs TIDAK ditaruh di public/: web server statis Hostinger (hcdn) mengirimnya sebagai text/plain sehingga modul ES
// ditolak browser (undangan 3D hitam). Berkas .mjs disalin ke legacy-pages/mjs/ dan disajikan route
// app/assets/[...path] dengan Content-Type JavaScript.
const SKIP = (p) => /\.(md|map|mjs)$/i.test(p) || p.endsWith(`${sep}assets${sep}config.js`);

for (const d of DIRS) {
  const from = join(SRC, d);
  if (!existsSync(from)) {
    console.error(`[sync-legacy-assets] Sumber ${from} tidak ada. Root build harus memuat seluruh repo (lihat docs/migration/02-hostinger-deployment.md).`);
    process.exit(1);
  }
  const to = join("public", d);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true, filter: (p) => !SKIP(p) });
}

// Modul .mjs (lihat SKIP) -> legacy-pages/mjs/<path relatif dari assets/>.
rmSync(join("legacy-pages", "mjs"), { recursive: true, force: true });
cpSync(join(SRC, "assets"), join("legacy-pages", "mjs"), { recursive: true, filter: (p) => { try { return statSync(p).isDirectory() || /\.mjs$/i.test(p); } catch { return false; } } });

// Halaman situs vanilla (tampilan production saat UI_MODE bukan "next"): semua <nama>.html di root + prerender/
// (artikel & kategori) -> legacy-pages/site/, disajikan route app/vp. Admin terpisah (di bawah, route terlindung).
rmSync(join("legacy-pages", "site"), { recursive: true, force: true });
mkdirSync(join("legacy-pages", "site"), { recursive: true });
for (const f of readdirSync(SRC)) {
  if (/^[a-z0-9-]+\.html$/.test(f) && !/^admin/.test(f)) cpSync(join(SRC, f), join("legacy-pages", "site", f));
}
if (existsSync(join(SRC, "prerender"))) cpSync(join(SRC, "prerender"), join("legacy-pages", "site", "prerender"), { recursive: true });
if (!existsSync(join("legacy-pages", "site", "index.html"))) { console.error("[sync-legacy-assets] index.html vanilla tidak ada."); process.exit(1); }

// Halaman admin vanilla: TIDAK di public/ (agar HTML admin hanya dikirim setelah pemeriksaan server di
// app/legacy-admin/route.ts), melainkan di legacy-pages/ yang ikut disalin ke folder standalone.
mkdirSync("legacy-pages", { recursive: true });
for (const f of ["admin.html", "admin-keamanan.html", "editor.html"]) {
  if (!existsSync(join(SRC, f))) { console.error(`[sync-legacy-assets] ${f} tidak ada.`); process.exit(1); }
  cpSync(join(SRC, f), join("legacy-pages", f));
}

const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
// Nomor WhatsApp pembayaran manual (sementara). Kosong = pembayaran lewat Midtrans. Hanya digit, format 62xxxxxxxxx.
const payWa = (process.env.NEXT_PUBLIC_PAYMENT_WHATSAPP ?? "").replace(/\D/g, "");
if (payWa && !/^62\d{8,13}$/.test(payWa)) { console.error("[sync-legacy-assets] NEXT_PUBLIC_PAYMENT_WHATSAPP harus berformat 62xxxxxxxxx."); process.exit(1); }
if (key && /service_role|sb_secret_/.test(key)) { console.error("[sync-legacy-assets] Kunci bukan anon/publishable. Dihentikan."); process.exit(1); }

writeFileSync(join("public", "assets", "config.js"), `/* DIBUAT OTOMATIS saat build Next (scripts/sync-legacy-assets.mjs) dari env NEXT_PUBLIC_*. Jangan diedit.
   Hanya nilai publik (URL + anon/publishable key, dilindungi RLS); tidak ada kunci rahasia. */
(function (w) {
  "use strict";
  var URL_ = ${JSON.stringify(url)}, KEY = ${JSON.stringify(key)};
  w.NM_CONFIG = { SUPABASE_URL: URL_, SUPABASE_ANON_KEY: KEY, ANALYTICS_ON: false, GA4_ID: "", SITE_URL: ${JSON.stringify(site)}, LOGIN_PATH: "/login", PAYMENT_WHATSAPP: ${JSON.stringify(payWa)} };

  /* Jembatan sesi: aplikasi Next menyimpan sesi Supabase di COOKIE (@supabase/ssr: nama sb-<ref>-auth-token, nilai
     "base64-" + base64url(JSON), dipecah .0/.1/... bila > 3180 karakter). Mesin vanilla membaca localStorage.
     - NM_CONFIG.AUTH_STORAGE: adaptor storage berformat sama, untuk klien supabase-js vanilla yang ikut MENYEGARKAN token
       (satu sumber kebenaran, refresh token tidak berpencar sehingga tidak memicu deteksi pemakaian ulang).
     - Cermin baca-saja ke localStorage untuk mesin yang hanya MEMBACA access_token (pratinjau 2D/3D). Tanpa sesi cookie,
       cermin dihapus agar sesi lama dari situs vanilla tidak terpakai. */
  var host = ""; try { host = new URL(URL_).hostname.split(".")[0]; } catch (e) {}
  var SKEY = host ? "sb-" + host + "-auth-token" : "", CHUNK = 3180, MAXAGE = 400 * 24 * 3600;
  function jar() { var o = {}; (document.cookie || "").split(/;\\s*/).forEach(function (c) { var i = c.indexOf("="); if (i > 0) { try { o[c.slice(0, i)] = decodeURIComponent(c.slice(i + 1)); } catch (e) {} } }); return o; }
  function b64urlDecode(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new TextDecoder().decode(u); }
  function b64urlEncode(t) { var u = new TextEncoder().encode(t), b = ""; for (var i = 0; i < u.length; i++) b += String.fromCharCode(u[i]); return btoa(b).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, ""); }
  function setCookie(n, v, age) { document.cookie = n + "=" + encodeURIComponent(v) + "; path=/; max-age=" + age + "; samesite=lax" + (location.protocol === "https:" ? "; secure" : ""); }
  function clear(k) { var j = jar(); Object.keys(j).forEach(function (n) { if (n === k || n.indexOf(k + ".") === 0) setCookie(n, "", 0); }); }
  var storage = {
    getItem: function (k) {
      var j = jar(), v = j[k];
      if (v == null) { var parts = []; for (var i = 0; j[k + "." + i] != null; i++) parts.push(j[k + "." + i]); if (!parts.length) return null; v = parts.join(""); }
      if (v.indexOf("base64-") === 0) { try { return b64urlDecode(v.slice(7)); } catch (e) { return null; } }
      return v;
    },
    setItem: function (k, val) {
      var enc = "base64-" + b64urlEncode(String(val)); clear(k);
      if (enc.length <= CHUNK) { setCookie(k, enc, MAXAGE); return; }
      for (var i = 0; i * CHUNK < enc.length; i++) setCookie(k + "." + i, enc.slice(i * CHUNK, (i + 1) * CHUNK), MAXAGE);
    },
    removeItem: function (k) { clear(k); }
  };
  w.NM_CONFIG.AUTH_STORAGE = storage;
  try { if (SKEY) { var s = storage.getItem(SKEY); if (s) w.localStorage.setItem(SKEY, s); else w.localStorage.removeItem(SKEY); } } catch (e) {}
})(window);
`);
console.log(`[sync-legacy-assets] ${DIRS.join(", ")} disalin ke public/; config.js dibuat (${url ? "URL dari env" : "URL KOSONG"}).`);
