// A5: uji pemeriksa SRI (ops/sri/sri.mjs audit). Hash dihitung sungguhan (sha384) dari isi contoh, bukan ditulis tangan.
import { createHash } from "node:crypto";
import { audit } from "../sri/sri.mjs";
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log("PASS ", n); } else { fail++; console.log("FAIL ", n); } };
const U = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/dist/umd/supabase.js";
const H = "sha384-" + createHash("sha384").update("isi-file-contoh").digest("base64");
const lock = { sri: { [U]: H }, vendor: {} };
const run = (files) => audit(Object.keys(files), lock, (f) => files[f]);
ok("skrip CDN tanpa integrity ditolak", run({ "a.html": `<script src="${U}"></script>` }).length === 1);
ok("integrity yang cocok + crossorigin diterima", run({ "a.html": `<script src="${U}" integrity="${H}" crossorigin="anonymous"></script>` }).length === 0);
ok("integrity tebakan/berbeda ditolak", run({ "a.html": `<script src="${U}" integrity="sha384-AAAA" crossorigin="anonymous"></script>` }).length === 1);
ok("integrity tanpa crossorigin ditolak", run({ "a.html": `<script src="${U}" integrity="${H}"></script>` }).length === 1);
ok("CDN yang tidak ada di lock ditolak", run({ "a.html": `<script src="https://evil.example/x.js"></script>` }).length === 1);
ok("gtag (pengecualian terdokumentasi) dilewati", run({ "a.html": `<script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script>` }).length === 0);
ok("import map ke CDN ditolak", run({ "s/index.html": `<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js"}}</script>` }).length === 1);
ok("import map ke /assets/vendor diterima", run({ "s/index.html": `<script type="importmap">{"imports":{"three":"/assets/vendor/three@0.169.0/build/three.module.js"}}</script>` }).length === 0);
ok("decoder DRACO dari CDN ditolak", run({ "s/x.js": `loader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/')` }).length === 1);
const loader = (m) => `const SRI = /*SRI-LOCK*/${m}/*/SRI-LOCK*/; const s = d.createElement("script"); loadScript("mv", "${U}", true);`;
ok("loader dinamis tanpa peta SRI ditolak", run({ "assets/admin-assets.js": loader("{}") }).length === 1);
ok("loader dinamis dengan peta SRI yang cocok diterima", run({ "assets/admin-assets.js": loader(JSON.stringify({ [U]: H })) }).length === 0);
// repo sebenarnya: sebelum `fetch`+`apply` dijalankan, pemeriksaan HARUS gagal (tidak ada SRI palsu yang lolos)
import { existsSync, readFileSync } from "node:fs";
const lockFile = new URL("../sri/sri-lock.json", import.meta.url);
const hasLock = existsSync(lockFile) && Object.keys(JSON.parse(readFileSync(lockFile, "utf8")).sri || {}).length > 0;
if (hasLock) ok("repo: semua skrip eksternal terkunci", audit().length === 0);
else ok("repo tanpa sri-lock.json ditandai bermasalah (tidak ada SRI palsu yang lolos)", audit().length > 0);
console.log(`\n${pass} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
