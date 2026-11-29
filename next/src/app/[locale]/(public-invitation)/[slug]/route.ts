import { headers } from "next/headers";
import { getPublicInvitation, mediaUrl, obj, text } from "@/features/invitations/public";
import { BOOT_MARKUP, NOSCRIPT_MARKUP } from "@/features/invitations/shell-markup";

/**
 * Undangan publik `/<slug>` dirender oleh mesin undangan 2D yang sudah teruji di situs vanilla (assets/invite/core,
 * 88 tema), bukan dibangun ulang di React. Paket Signature diarahkan mesin ke build 3D (/assets-signature/invite/…),
 * Luxe dengan ?t= ke venue live (/live/?t=…).
 *
 * Dokumen HTML utuh (bukan halaman React) agar CSS mesin tidak bertabrakan dengan layout aplikasi. Skrip memakai nonce
 * dari middleware (CSP strict-dynamic, tanpa 'unsafe-inline'). Server memeriksa ketersediaan lebih dulu sehingga alamat
 * yang tidak aktif/kedaluwarsa/salah mendapat HTTP 404 sungguhan (bukan 200 dengan pesan di browser).
 */
export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
const V = { data: 12, theme: 5, motion: 3, engine: 7, boot: 2, css: 7 }; // penanda cache (sama dengan undangan.html)

function page(nonce: string, head: string, body: string, status: number) {
  const n = nonce ? ` nonce="${esc(nonce)}"` : "";
  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
${head}
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="/assets/invite/core/engine.css?v=${V.css}">
</head><body>
${body.replaceAll("<script ", `<script${n} `)}
</body></html>`;
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}

export async function GET(_req: Request, { params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { slug } = await params;
  const nonce = (await headers()).get("x-nonce") ?? "";
  const inv = await getPublicInvitation(slug);

  if (!inv) {
    return page(nonce, "<title>Halaman tidak ditemukan | NusaMora</title>",
      `<div class="boot"><div><h1>Halaman tidak ditemukan</h1><p>Undangan ini belum dipublikasikan, sudah berakhir masa aktifnya, atau alamatnya salah ketik.</p><a href="/">Ke NusaMora</a></div></div>`, 404);
  }

  const c = obj(inv.content), names = obj(c.names), photos = obj(c.photos);
  const heading = [text(names.a, 80), text(names.b, 80)].filter(Boolean).join(" & ") || text(inv.title, 120) || "Undangan";
  const cover = mediaUrl(photos.cover, process.env.NEXT_PUBLIC_SUPABASE_URL);
  // Pratinjau tautan saat dibagikan (WhatsApp): judul + foto sampul. Semua nilai di-escape; foto lolos aturan A3.
  const head = [
    `<title>${esc(heading)} | Undangan</title>`,
    `<meta name="description" content="Undangan digital ${esc(heading)}.">`,
    `<meta property="og:title" content="${esc(heading)}">`,
    `<meta property="og:type" content="website">`,
    cover ? `<meta property="og:image" content="${esc(cover)}">` : "",
  ].filter(Boolean).join("\n");

  const body = `${BOOT_MARKUP}
${NOSCRIPT_MARKUP}
<script src="/assets/config.js"></script>
<script src="/assets/invite/core/data.js?v=${V.data}"></script>
<script src="/assets/invite/core/theme.js?v=${V.theme}"></script>
<script src="/assets/invite/core/motion.js?v=${V.motion}"></script>
<script src="/assets/invite/core/engine.js?v=${V.engine}"></script>
<script src="/assets/invite/core/boot.js?v=${V.boot}"></script>`;
  return page(nonce, head, body, 200);
}
