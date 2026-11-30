/**
 * Rute halaman statis vanilla yang disajikan dari `public/` (disalin saat build oleh scripts/sync-legacy-assets.mjs).
 * Server statis Next tidak melayani `index.html` untuk alamat folder, dan build 3D memakai path relatif
 * (`js/preview/main.js`) sehingga alamat foldernya WAJIB bergaris miring akhir. Dipanggil paling awal di middleware.
 */
export const THEMES_3D = new Set([
  "minang-royal", "keraton-jawa", "betawi-heritage", "dusk-flower-garden", "golden-hour-estate", "chinese-imperial", "korean-royal",
  "bali-royal", "sundanese-royal", "bugis-makassar-royal", "malay-royal", "football-champions", "hut-ri-17-agustus", "corporate-anniversary-25",
]);
const LIVE_PAGES = new Set(["jawa-tengah"]);

export type LegacyAction = { type: "rewrite" | "redirect"; to: string } | { type: "notfound" } | null;

/**
 * Mode tampilan. "vanilla" (bawaan production, keputusan pemilik 30 Nov 2026): halaman situs lama disajikan APA ADANYA
 * (tampilan identik) lewat route app/vp; "next": halaman React rebuild (dipakai e2e CI dan bila kelak diaktifkan).
 */
export type UiMode = "vanilla" | "next";
export const uiMode = (): UiMode => (process.env.UI_MODE === "next" ? "next" : "vanilla");

/** Mode next: URL lama situs vanilla -> rute Next. */
const OLD_REDIRECTS: Record<string, string> = { "/masuk": "/login", "/daftar": "/register", "/akun": "/dashboard", "/konten": "/artikel" };

/** Halaman vanilla (berkas <nama>.html di root repo) yang dilayani di /<nama>. Admin dilayani route terlindung tersendiri. */
export const VANILLA_PAGES = new Set(["masuk", "daftar", "akun", "buat", "editor", "pembayaran", "paket", "template", "preview",
  "lupa-password", "atur-password", "syarat-ketentuan", "kebijakan-privasi", "cari-teman", "konten", "portofolio",
  // mesin undangan 2D: demo template Essential (/undangan?demo=1&theme=…) & pratinjau pemilik (/undangan?preview=<id>)
  "undangan"]);
/** Mode vanilla: URL rebuild Next (dari email/tautan yang sempat beredar) -> halaman vanilla setara. */
const NEXT_TO_VANILLA: Record<string, string> = {
  "/login": "/masuk", "/register": "/daftar", "/dashboard": "/akun", "/create": "/buat", "/pricing": "/paket", "/templates": "/template",
  "/payment": "/pembayaran", "/editor-3d": "/editor", "/forgot-password": "/lupa-password", "/reset-password": "/atur-password",
  "/articles": "/artikel", "/article": "/artikel", "/konten": "/artikel", "/index": "/",
};
/** Pengalihan 301 lama dari .htaccess. */
const MOVED: Record<string, string> = {
  "/artikel/cara-membuat-undangan-pernikahan-digital": "/artikel/cara-membuat-undangan-pernikahan-digital-sendiri-tanpa-keahlian-desain",
  "/artikel/retirement-party-ide-perayaan-pensiun-menghargai-perjalanan-karyawan": "/artikel/retirement-celebration-cara-mengadakan-acara-pensiun-penuh-apresiasi",
  "/template/lamaran": "/template/pernikahan", "/template/aqiqah": "/template/ulang-tahun",
};
const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";

/** Pemetaan URL situs vanilla (setara .htaccess). null = bukan halaman vanilla (undangan /<slug>, API, dll.). */
export function vanillaRoute(p: string): LegacyAction {
  if (p === "/en") return { type: "redirect", to: "/" };
  if (p.startsWith("/en/")) return { type: "redirect", to: p.slice(3) };
  if (p === "/") return { type: "rewrite", to: "/vp/page/index" };
  const html = /^\/([a-z0-9-]+)\.html$/.exec(p)?.[1];
  if (html) return { type: "redirect", to: html === "index" ? "/" : `/${html}` };
  if (NEXT_TO_VANILLA[p]) return { type: "redirect", to: NEXT_TO_VANILLA[p] };
  if (p.startsWith("/dashboard/")) return { type: "redirect", to: "/akun" };
  if (p.startsWith("/article/")) return { type: "redirect", to: `/artikel/${p.slice(9)}` };
  if (MOVED[p]) return { type: "redirect", to: MOVED[p] };
  if (p === "/artikel") return { type: "rewrite", to: "/vp/artikel" };
  const art = new RegExp(`^/artikel/(${SLUG})$`).exec(p)?.[1];
  if (art) return { type: "rewrite", to: `/vp/artikel/${art}` };
  if (/^\/(bantuan|tutorial)$/.test(p) || new RegExp(`^/info/${SLUG}$`).test(p)) return { type: "rewrite", to: "/vp/page/konten" };
  if (new RegExp(`^/portofolio/${SLUG}$`).test(p)) return { type: "rewrite", to: "/vp/page/portofolio" };
  const kat = new RegExp(`^/template/(${SLUG})$`).exec(p)?.[1];
  if (kat) return { type: "rewrite", to: `/vp/kategori/${kat}` };
  const name = p.slice(1);
  if (VANILLA_PAGES.has(name)) return { type: "rewrite", to: `/vp/page/${name}` };
  return null;
}

/** Alamat publik panel admin & halaman keamanan (MFA) admin. */
export const ADMIN_PATH = "/staff";
export const ADMIN_MFA_PATH = "/staff/keamanan";
/** Ada cookie sesi Supabase (@supabase/ssr: sb-<ref>-auth-token, bisa terpecah .0/.1). Hanya penyaring awal; admin tetap
 *  diperiksa di server (serveLegacyAdmin) dan izin data ditegakkan database. */
export const hasSessionCookie = (names: Iterable<string>): boolean => { for (const n of names) if (/^sb-[a-z0-9]+-auth-token(\.\d+)?$/.test(n)) return true; return false; };

export function legacyStatic(pathname: string, mode: UiMode = uiMode()): LegacyAction {
  // Panel admin vanilla (sudah teruji) di alamat yang tidak mudah ditebak (/staff, keputusan pemilik 30 Nov 2026), disajikan
  // route handler yang memeriksa admin di server. Middleware hanya meneruskan bila ada cookie sesi; tanpa itu /staff
  // diperlakukan seperti alamat acak (404 standar). /admin, /en/admin, /admin-keamanan lama kini 404 biasa.
  if (pathname === ADMIN_PATH) return { type: "rewrite", to: "/legacy-admin" };
  if (pathname === ADMIN_MFA_PATH) return { type: "rewrite", to: "/legacy-admin/keamanan" };
  if (mode === "vanilla") {
    const v = vanillaRoute(pathname);
    if (v) return v;
  } else {
    if (pathname === "/editor-3d") return { type: "rewrite", to: "/legacy-editor" };
    const old = OLD_REDIRECTS[pathname];
    if (old) return { type: "redirect", to: old };
  }
  if (!/^\/(assets|assets-signature|live)(\/|$)/.test(pathname)) return null;
  if (/^\/assets-signature\/invite(\/|\/index)?$/.test(pathname)) return { type: "rewrite", to: "/assets-signature/invite/index.html" };
  const t = /^\/assets-signature\/invite\/([a-z0-9-]+)(\/?)$/.exec(pathname);
  if (t?.[1] && THEMES_3D.has(t[1])) return t[2] ? { type: "rewrite", to: `/assets-signature/invite/${t[1]}/index.html` } : { type: "redirect", to: `/assets-signature/invite/${t[1]}/` };
  if (pathname === "/live") return { type: "redirect", to: "/live/" };
  if (pathname === "/live/") return { type: "rewrite", to: "/live/index.html" };
  const l = /^\/live\/([a-z0-9-]+)$/.exec(pathname);
  if (l?.[1] && LIVE_PAGES.has(l[1])) return { type: "rewrite", to: `/live/${l[1]}.html` };
  // Sisa path tanpa ekstensi di bawah folder aset: tidak ada halaman di sana.
  return { type: "notfound" };
}

/**
 * CSP untuk halaman HTML vanilla (build 3D generated, venue live, bingkai pratinjau 2D). Build 3D memakai importmap
 * inline dan venue live memakai skrip inline + three r128 dari cdnjs, sehingga 'unsafe-inline' diperlukan; isinya
 * dikendalikan repo (bukan masukan pengguna). Sama dengan kebijakan situs vanilla (.htaccess), tanpa Google Analytics.
 */
export function legacyCsp(): string {
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://app.midtrans.com https://app.sandbox.midtrans.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob: https:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.midtrans.com https://api.sandbox.midtrans.com",
    "frame-src 'self' https://app.midtrans.com https://app.sandbox.midtrans.com https://maps.google.com https://www.google.com https://www.youtube-nocookie.com",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "report-uri /api/csp-report",
  ].join("; ");
}
