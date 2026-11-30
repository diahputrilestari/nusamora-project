import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Modul ES .mjs aset vanilla (importmap build 3D: /assets/vendor/zustand@4.5.5/esm/vanilla.mjs). Web server statis
 * Hostinger tidak mengenal .mjs dan mengirimnya sebagai text/plain, sehingga browser menolak modul dan undangan 3D
 * tidak tampil. Berkas .mjs sengaja tidak ada di public/ (scripts/sync-legacy-assets.mjs) dan disajikan di sini dengan
 * Content-Type JavaScript. Hanya .mjs, hanya dari legacy-pages/mjs/, segmen path divalidasi (tanpa ..).
 */
const SEG = /^[A-Za-z0-9@._-]{1,80}$/;

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const ok = Array.isArray(path) && path.length > 0 && path.length <= 8 && path.every((s) => SEG.test(s) && s !== "." && s !== "..")
    && /\.mjs$/.test(path[path.length - 1] ?? "");
  if (!ok) return new Response("Not Found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  try {
    const body = readFileSync(join(process.cwd(), "legacy-pages", "mjs", ...path));
    return new Response(body, { status: 200, headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "public, max-age=604800", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new Response("Not Found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
