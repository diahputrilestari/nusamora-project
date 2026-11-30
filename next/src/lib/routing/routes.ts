/**
 * Strategi resolusi rute NusaMora (sumber kebenaran tunggal, tanpa dependensi agar bisa diuji `node --test`).
 *
 * - Bahasa Indonesia = default, TANPA awalan: `/`, `/masuk`, `/akun`, `/<slug-undangan>`.
 * - Bahasa lain berawalan: `/en`, `/en/login`, `/en/dashboard`, `/en/<slug-undangan>`.
 * - URL undangan lama `/<slug>` tetap bekerja: segmen pertama yang bukan locale dan bukan rute tercadang = slug.
 * - Kode locale (`id`, `en`) 2 karakter, sedangkan slug undangan minimal 3 karakter (constraint DB), jadi keduanya
 *   tidak pernah bertabrakan. Nama rute tercadang tidak boleh dipakai sebagai slug (lihat RESERVED_SEGMENTS).
 *
 * Rute final (keputusan pemilik 29 Nov 2026): `/login`, `/register`, `/dashboard`, `/admin` sama di kedua bahasa;
 * nama lama situs vanilla (`/masuk`, `/akun`, dst.) tetap tercadang agar tidak pernah menjadi slug undangan.
 */
export const LOCALES = ["id", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "id";

/** Rute internal (nama folder di src/app/[locale]) -> pathname publik per bahasa (keputusan pemilik 29 Nov 2026). */
export const PATHNAMES = {
  "/": "/",
  "/login": "/login",
  "/register": "/register",
  "/dashboard": "/dashboard",
  "/dashboard/account": { id: "/dashboard/akun", en: "/dashboard/account" },
  "/dashboard/guests": { id: "/dashboard/tamu", en: "/dashboard/guests" },
  "/admin": "/admin",
  "/forgot-password": { id: "/lupa-password", en: "/forgot-password" },
  "/reset-password": { id: "/atur-password", en: "/reset-password" },
  "/create": { id: "/buat", en: "/create" },
  "/editor": "/editor",
  "/preview": "/preview",
  "/payment": { id: "/pembayaran", en: "/payment" },
  "/pricing": { id: "/paket", en: "/pricing" },
  "/templates": { id: "/template", en: "/templates" },
  "/articles": { id: "/artikel", en: "/article" },
  "/articles/[slug]": { id: "/artikel/[slug]", en: "/article/[slug]" },
} as const;
export type InternalRoute = keyof typeof PATHNAMES;

/** Format slug sama dengan constraint/RPC database (huruf kecil, angka, tanda hubung; 3-40 karakter). */
export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const isValidSlug = (s: string): boolean => s.length >= 3 && s.length <= 40 && SLUG_RE.test(s);

/**
 * Segmen tingkat atas yang BUKAN slug undangan: rute Next.js (semua bentuk bahasa), rute situs lama yang masih
 * dilayani frontend lama selama migrasi, folder aset/sistem. Undangan dengan slug ini tidak akan pernah terjangkau.
 */
export const RESERVED_SEGMENTS: readonly string[] = [
  // rute aplikasi Next.js (semua bentuk publik + nama internal)
  "login", "register", "dashboard", "admin", "paket", "pricing", "template", "templates", "artikel", "article", "articles",
  "api", "auth", "logout", "reset-password", "forgot-password", "account", "settings", "checkout", "invoice", "editor", "preview", "create", "payment",
  // nama lama yang tetap dicadangkan (pernah dipakai situs vanilla / tautan SEO lama)
  "masuk", "daftar", "akun", "lupa-password", "atur-password", "buat", "pembayaran", "admin-keamanan", "cari-teman", "konten",
  "bantuan", "tutorial", "info", "portofolio", "syarat-ketentuan", "kebijakan-privasi", "live", "undangan",
  // aset & sistem
  "assets", "assets-signature", "prerender", "next", "static", "robots", "sitemap", "favicon",
  // rute penyaji halaman vanilla di Next (editor 3D lanjutan, panel admin)
  "editor-3d", "legacy-admin", "legacy-editor",
  // alamat panel admin (lib/routing/legacy-static.ts ADMIN_PATH)
  "staff",
];
const RESERVED = new Set(RESERVED_SEGMENTS);
export const isReservedSegment = (s: string): boolean => RESERVED.has(s.toLowerCase());

/** Karakter yang diizinkan di path (selaras daftar putih middleware). */
export const OK_PATH = /^[A-Za-z0-9\-._~/]*$/;

export type Resolved =
  | { kind: "page"; locale: Locale; route: InternalRoute }
  | { kind: "invitation"; locale: Locale; slug: string }
  | { kind: "not-found"; locale: Locale; reason: "bad-chars" | "reserved" | "bad-slug" | "unknown" | "internal-name" };

const isLocale = (s: string | undefined): s is Locale => !!s && (LOCALES as readonly string[]).includes(s);
const publicPath = (route: InternalRoute, locale: Locale): string => {
  const p = PATHNAMES[route];
  return typeof p === "string" ? p : p[locale];
};

/**
 * Menentukan apa yang dilayani untuk sebuah pathname publik. Dipakai uji rute dan dokumentasi; perilaku runtime
 * dijalankan oleh next-intl (localePrefix "as-needed" + pathnames) dan App Router dengan aturan yang sama.
 */
export function resolvePath(pathname: string): Resolved {
  const clean = pathname.split(/[?#]/)[0] ?? "/";
  if (!OK_PATH.test(clean)) return { kind: "not-found", locale: DEFAULT_LOCALE, reason: "bad-chars" };
  const parts = clean.split("/").filter(Boolean);
  let locale: Locale = DEFAULT_LOCALE;
  if (isLocale(parts[0])) {
    // `/id/...` dialihkan next-intl ke bentuk tanpa awalan; hasil akhirnya tetap locale id.
    locale = parts[0];
    parts.shift();
  }
  const path = "/" + parts.join("/");
  for (const route of Object.keys(PATHNAMES) as InternalRoute[]) {
    if (route.includes("[")) continue;
    if (publicPath(route, locale) === path) return { kind: "page", locale, route };
  }
  // halaman detail artikel: /artikel/<slug> (id) atau /article/<slug> (en)
  if (parts.length === 2 && parts[0] === publicPath("/articles", locale).slice(1) && isValidSlug(parts[1]!)) return { kind: "page", locale, route: "/articles/[slug]" };
  // nama internal yang punya nama publik berbeda (mis. /login dalam bahasa id) bukan halaman di bahasa itu
  for (const route of Object.keys(PATHNAMES) as InternalRoute[]) {
    if (!route.includes("[") && route === path && publicPath(route, locale) !== path) return { kind: "not-found", locale, reason: "internal-name" };
  }
  if (parts.length === 1) {
    const seg = parts[0]!;
    if (isReservedSegment(seg)) return { kind: "not-found", locale, reason: "reserved" };
    if (!isValidSlug(seg)) return { kind: "not-found", locale, reason: "bad-slug" };
    return { kind: "invitation", locale, slug: seg };
  }
  return { kind: "not-found", locale, reason: "unknown" };
}

/** Pathname publik untuk rute internal pada bahasa tertentu (dengan awalan untuk bahasa non-default). */
export function hrefFor(route: Exclude<InternalRoute, `${string}[${string}`>, locale: Locale): string {
  const p = publicPath(route, locale);
  if (locale === DEFAULT_LOCALE) return p;
  return p === "/" ? `/${locale}` : `/${locale}${p}`;
}

/** Mempersempit string locale dari params rute (Next mengetik params sebagai string). */
export const toLocale = (s: string | undefined): Locale => (isLocale(s) ? s : DEFAULT_LOCALE);
