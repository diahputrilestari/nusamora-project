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

/** URL lama situs vanilla yang masih dipakai tautan/kode vanilla -> rute Next. */
const OLD_REDIRECTS: Record<string, string> = { "/masuk": "/login", "/daftar": "/register", "/akun": "/dashboard", "/konten": "/artikel" };

export function legacyStatic(pathname: string): LegacyAction {
  // Panel admin vanilla (sudah teruji) disajikan route handler yang memeriksa admin di server lebih dulu.
  if (pathname === "/admin" || pathname === "/en/admin") return { type: "rewrite", to: "/legacy-admin" };
  if (pathname === "/editor-3d") return { type: "rewrite", to: "/legacy-editor" };
  if (pathname === "/admin-keamanan") return { type: "rewrite", to: "/legacy-admin/keamanan" };
  const old = OLD_REDIRECTS[pathname];
  if (old) return { type: "redirect", to: old };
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
    "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob: https:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
    "frame-src https://maps.google.com https://www.google.com https://www.youtube-nocookie.com",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "report-uri /api/csp-report",
  ].join("; ");
}
