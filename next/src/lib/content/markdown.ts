/**
 * Parser markdown sederhana untuk isi artikel/FAQ dari admin (subset yang sama dengan renderer lama konten.js):
 * heading #..###, kutipan >, daftar - / *, paragraf, **tebal**, *miring*, [tautan](url), ![gambar](url).
 * Menghasilkan pohon data (bukan HTML), dirender React tanpa dangerouslySetInnerHTML. URL disaring safeHref.
 */
export type Inline =
  | { t: "text"; v: string }
  | { t: "strong"; v: string }
  | { t: "em"; v: string }
  | { t: "link"; v: string; href: string; external: boolean }
  | { t: "img"; alt: string; src: string }
  | { t: "br" };
export type Block =
  | { t: "h"; level: 2 | 3 | 4; c: Inline[] }
  | { t: "quote"; lines: Inline[][] }
  | { t: "ul"; items: Inline[][] }
  | { t: "p"; lines: Inline[][] };

/** Hanya https://, http:// (dinaikkan ke https), mailto:, atau path relatif situs sendiri. */
export function safeHref(u: string): string {
  const s = u.trim();
  if (/^\/(?!\/)/.test(s)) return s;
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(s)) return s;
  try {
    const x = new URL(s);
    if (x.protocol === "https:" || x.protocol === "http:") { if (x.username || x.password) return ""; x.protocol = "https:"; return x.toString(); }
  } catch { /* bukan URL */ }
  return "";
}

const TOKEN = /!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|(^|[\s(])\*([^*\n]+)\*/g;

export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of s.matchAll(TOKEN)) {
    const start = m.index!;
    const lead = m[6] ?? "";
    if (start + lead.length > last) out.push({ t: "text", v: s.slice(last, start) + lead });
    if (m[2] !== undefined) { const src = safeHref(m[2]); out.push(src ? { t: "img", alt: m[1] ?? "", src } : { t: "text", v: m[1] ?? "" }); }
    else if (m[4] !== undefined) { const href = safeHref(m[4]); out.push(href ? { t: "link", v: m[3]!, href, external: !href.startsWith("/") } : { t: "text", v: m[3]! }); }
    else if (m[5] !== undefined) out.push({ t: "strong", v: m[5] });
    else if (m[7] !== undefined) out.push({ t: "em", v: m[7] });
    last = start + m[0].length;
  }
  if (last < s.length) out.push({ t: "text", v: s.slice(last) });
  return out.filter((x) => x.t !== "text" || x.v !== "");
}

export function parseMarkdown(text: unknown, maxLen = 60_000): Block[] {
  const src = typeof text === "string" ? text.slice(0, maxLen).replace(/\r/g, "") : "";
  const blocks: Block[] = [];
  for (const b of src.split(/\n{2,}/)) {
    const lines = b.split("\n").filter((l) => l.trim() !== "");
    if (!lines.length) continue;
    const h = /^(#{1,4})\s+(.+)$/.exec(lines[0]!);
    // Markdown standar: ## = h2. Judul halaman sudah h1, jadi "#" juga diturunkan ke h2.
    if (h && lines.length === 1) { blocks.push({ t: "h", level: Math.max(2, h[1]!.length) as 2 | 3 | 4, c: parseInline(h[2]!) }); continue; }
    if (lines.every((l) => /^>\s?/.test(l))) { blocks.push({ t: "quote", lines: lines.map((l) => parseInline(l.replace(/^>\s?/, ""))) }); continue; }
    if (lines.every((l) => /^\s*[-*]\s+/.test(l))) { blocks.push({ t: "ul", items: lines.map((l) => parseInline(l.replace(/^\s*[-*]\s+/, ""))) }); continue; }
    blocks.push({ t: "p", lines: lines.map(parseInline) });
  }
  return blocks;
}

/** Teks polos untuk meta description / perkiraan waktu baca. */
export const plainText = (t: unknown): string =>
  (typeof t === "string" ? t : "").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#*_>`-]/g, " ").replace(/\s+/g, " ").trim();
