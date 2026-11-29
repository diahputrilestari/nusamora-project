// A3 (renderer): uji photoUrl di assets/invite/core/data.js — kode ASLI diambil dari file, dijalankan di vm (bukan salinan).
import { readFileSync } from "node:fs";
import vm from "node:vm";
const src = readFileSync(new URL("../../assets/invite/core/data.js", import.meta.url), "utf8");
const pick = (name) => { const m = src.match(new RegExp(`function ${name}\\(([^)]*)\\) \\{[\\s\\S]*?\\n  \\}|function ${name}\\([^)]*\\) \\{[^\\n]*\\}`)); if (!m) throw new Error("fungsi tidak ditemukan: " + name); return m[0]; };
const ctx = { BASE: "https://abcd.supabase.co", URL };
vm.createContext(ctx);
vm.runInContext(pick("str") + "\n" + pick("photoUrl") + "\nthis.photoUrl = photoUrl;", ctx);
const cases = [
  ["https://abcd.supabase.co/storage/v1/object/public/invitation-media/u1/a.webp", true],
  ["/assets/img/demo/cover.webp", true],
  ["https://evil.com/storage/v1/object/public/invitation-media/u1/a.webp", false],
  ["http://abcd.supabase.co/storage/v1/object/public/invitation-media/u1/a.webp", false],
  ["https://abcd.supabase.co:8443/storage/v1/object/public/x.webp", false],
  ["https://user:pw@abcd.supabase.co/storage/v1/object/public/x.webp", false],
  ["https://abcd.supabase.co/rest/v1/rpc/x", false],
  ["//evil.com/a.webp", false],
  ["/assets/../backend/x.sql", false],
  ["javascript:alert(1)", false],
  ["https://127.0.0.1/a.webp", false],
  ["", false],
];
let fail = 0;
for (const [u, want] of cases) { const got = !!ctx.photoUrl(u); console.log(got === want ? "PASS" : "FAIL", want ? "terima" : "tolak ", u); if (got !== want) fail++; }
console.log(`\n${cases.length - fail} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
