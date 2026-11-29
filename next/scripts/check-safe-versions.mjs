// Gagal bila versi Next.js / React yang BENAR-BENAR terpasang (node_modules, bukan package.json) di bawah batas aman.
// Batas: next 15.5.29 (rilis keamanan 3 Nov 2026, mencakup CVE-2025-55182/66478, 55183, 55184/67779 dan rilis 2026),
// react/react-dom 19.1.9 (garis 19.1). Naikkan angka ini setiap ada advisory baru.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const MIN = { next: "15.5.29", react: "19.1.9", "react-dom": "19.1.9" };
const parse = (v) => v.split("-")[0].split(".").map(Number);
const lt = (a, b) => { const x = parse(a), y = parse(b); for (let i = 0; i < 3; i++) { if (x[i] !== y[i]) return x[i] < y[i]; } return false; };
let bad = 0;
for (const [name, min] of Object.entries(MIN)) {
  const v = JSON.parse(readFileSync(require.resolve(`${name}/package.json`), "utf8")).version;
  const ok = !lt(v, min);
  console.log(`${ok ? "OK  " : "GAGAL"} ${name}@${v} (minimal ${min})`);
  if (!ok) bad++;
}
// postcss: GHSA-r28c-9q8g-f849, GHSA-6g55-p6wh-862q, GHSA-fxqj-rqcc-2cmp, GHSA-qx2v-qp2m-jg93 diperbaiki di 8.5.23.
// Next 15 membawa salinan postcss sendiri; dipaksa lewat "overrides" di package.json. Periksa setiap salinan yang terpasang.
for (const p of ["node_modules/postcss/package.json", "node_modules/next/node_modules/postcss/package.json"]) {
  if (!existsSync(p)) continue;
  const v = JSON.parse(readFileSync(p, "utf8")).version, ok = !lt(v, "8.5.23");
  console.log(`${ok ? "OK  " : "GAGAL"} ${p.replace("/package.json", "")}@${v} (minimal 8.5.23)`);
  if (!ok) bad++;
}
if (bad) process.exit(1);
