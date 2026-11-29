// Memeriksa aksesibilitas URL media dari hasil media-audit.sql (CSV). Dijalankan OPERATOR dari mesinnya sendiri,
// bukan oleh server aplikasi. Hanya HEAD (tanpa mengunduh isi), tanpa cookie, timeout 8 detik, maksimal 4 paralel.
// Pakai: node ops/media/check-access.mjs media-audit.csv > media-audit-akses.csv
import { readFileSync } from "node:fs";
const [file] = process.argv.slice(2);
if (!file) { console.error("pakai: node ops/media/check-access.mjs media-audit.csv"); process.exit(2); }
const parse = (line) => { const out = []; let cur = "", q = false; for (let i = 0; i < line.length; i++) { const ch = line[i];
  if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
  else if (ch === '"') q = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; };
const rows = readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean).map(parse);
const head = rows.shift(), iu = head.indexOf("media_url");
const esc = (v) => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
async function probe(u) {
  if (!/^https:\/\//i.test(u)) return "tidak-diperiksa (bukan https absolut)";
  try { const r = await fetch(u, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(8000) });
    return `${r.status} ${r.headers.get("content-type") || ""}`.trim(); } catch (e) { return "gagal: " + (e?.name || "error"); }
}
console.log([...head, "accessibility"].join(","));
for (let i = 0; i < rows.length; i += 4) {
  const batch = rows.slice(i, i + 4);
  const res = await Promise.all(batch.map((r) => probe(r[iu] || "")));
  batch.forEach((r, k) => console.log([...r, res[k]].map(esc).join(",")));
}
