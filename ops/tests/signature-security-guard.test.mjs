// Penjaga regresi: file Signature (hasil build dari sumber TypeScript yang TIDAK ada di repo) harus tetap memuat
// perbaikan Batch A. Bila template dibangun ulang dari sumber lama, tes ini gagal sebelum perubahan keamanan hilang.
import { readFileSync, readdirSync } from "node:fs";
const root = new URL("../../assets-signature/invite/", import.meta.url);
const themes = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
let fail = 0; const ok = (n, c) => { console.log(c ? "PASS" : "FAIL", n); if (!c) fail++; };
ok("14 template Signature ditemukan", themes.length === 14);
for (const t of themes) {
  const g = readFileSync(new URL(`${t}/js/preview/guest.js`, root), "utf8");
  const r = readFileSync(new URL(`${t}/js/data/remote.js`, root), "utf8");
  const h = readFileSync(new URL(`${t}/index.html`, root), "utf8");
  const gl = readFileSync(new URL(`${t}/js/utils/gltf.js`, root), "utf8");
  ok(`[${t}] RSVP/ucapan lewat Edge guest-submit (A1)`, g.includes("/functions/v1/guest-submit") && !/rpc\(\s*['"]submit_(rsvp|wish)/.test(g));
  ok(`[${t}] kolom kode edit RSVP (A2)`, g.includes('id="k"') && g.includes("code:"));
  ok(`[${t}] foto lewat photoUrl (A3)`, /const photoUrl = /.test(r) && r.includes("w.couplePhoto = photoUrl(") && r.includes("map(photoUrl)") && !/target\.photo = url\(/.test(r));
  ok(`[${t}] import map ke /assets/vendor (A5)`, h.includes('"/assets/vendor/three@0.169.0/build/three.module.js"') && !/importmap[\s\S]*?https:\/\/cdn/.test(h));
  ok(`[${t}] decoder DRACO dari /assets/vendor (A5)`, gl.includes("setDecoderPath('/assets/vendor/draco/1.5.7/')"));
}
console.log(fail ? `\nGAGAL ${fail}` : "\nSEMUA LULUS"); process.exit(fail ? 1 : 0);
