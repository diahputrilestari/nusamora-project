import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { VANILLA_PAGES } from "@/lib/routing/legacy-static";

/**
 * Halaman situs vanilla disajikan APA ADANYA (tampilan identik dengan situs lama). Hanya dicapai lewat rewrite middleware
 * (lib/routing/legacy-static.ts, setara .htaccess): /vp/page/<nama>, /vp/artikel[/<slug>], /vp/kategori/<slug>.
 * Berkas dari legacy-pages/site/ (disalin saat build oleh scripts/sync-legacy-assets.mjs). Nama divalidasi; tanpa "..".
 */
export const dynamic = "force-dynamic";
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ROOT = () => join(process.cwd(), "legacy-pages", "site");

function html(file: string, status = 200) {
  return new Response(readFileSync(join(ROOT(), file)), {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=0, must-revalidate" },
  });
}
const notFound = () => new Response("<!doctype html><html lang=\"id\"><head><meta charset=\"utf-8\"><title>Halaman tidak ditemukan | NusaMora</title></head><body><h1>Halaman tidak ditemukan</h1><p><a href=\"/\">Kembali ke beranda</a></p></body></html>",
  { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } });

export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const [kind, ...rest] = (await params).path ?? [];
  const query = new URL(req.url).search;
  try {
    if (kind === "page" && rest.length === 1 && (rest[0] === "index" || VANILLA_PAGES.has(rest[0]!))) return html(`${rest[0]}.html`);
    if (kind === "artikel" && rest.length === 0) return html(!query && existsSync(join(ROOT(), "prerender/artikel/index.html")) ? "prerender/artikel/index.html" : "konten.html");
    if (kind === "artikel" && rest.length === 1 && SLUG.test(rest[0]!)) {
      const f = `prerender/artikel/${rest[0]}.html`;
      return html(existsSync(join(ROOT(), f)) ? f : "konten.html");
    }
    if (kind === "kategori" && rest.length === 1 && SLUG.test(rest[0]!)) {
      const f = `prerender/kategori/${rest[0]}.html`;
      return existsSync(join(ROOT(), f)) ? html(f) : notFound();
    }
  } catch { /* berkas tidak ada di build ini */ }
  return notFound();
}
