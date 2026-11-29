#!/usr/bin/env node
// Security Batch A — A5: Subresource Integrity + self-host untuk skrip pihak ketiga.
//
// Hash TIDAK pernah ditulis tangan atau diperkirakan: hanya dihitung dari file yang benar-benar diunduh dari URL
// berversi tetap (pinned) di MANIFEST di bawah.
//
//   node ops/sri/sri.mjs fetch          # butuh internet: unduh, hitung sha384, tulis ops/sri/sri-lock.json + assets/vendor/**
//   node ops/sri/sri.mjs apply          # offline: pasang integrity+crossorigin, arahkan import map & DRACO ke assets/vendor
//   node ops/sri/sri.mjs check          # offline (CI): gagal bila ada skrip eksternal tanpa SRI yang cocok dengan lock
//   node ops/sri/sri.mjs verify-remote  # butuh internet (CI terjadwal): unduh ulang dan bandingkan dengan lock
//
// Kebijakan:
//  * <script src="https://..."> statis dan loader dinamis (admin-assets.js) -> integrity sha384 + crossorigin="anonymous".
//  * Modul ES Signature (three, addons, gsap, zustand) dan decoder DRACO -> di-host sendiri di /assets/vendor
//    (SRI untuk import map + impor relatif berantai tidak didukung merata oleh browser), sehingga tidak ada lagi CDN.
//  * Pengecualian terdokumentasi: Google Tag (gtag/js) — isinya berubah-ubah per properti sehingga SRI mustahil;
//    hanya dimuat setelah persetujuan analytics (assets/analytics.js). Midtrans Snap tidak dimuat di halaman ini
//    (redirect URL dari Edge Function).
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, posix } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const LOCK = join(ROOT, "ops/sri/sri-lock.json");

export const MANIFEST = {
  // file tunggal yang dipasang dengan SRI
  sri: [
    "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/dist/umd/supabase.js",
    "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js",
    "https://cdn.jsdelivr.net/npm/@google/model-viewer@3.5.0/dist/model-viewer.min.js",
    "https://cdnjs.cloudflare.com/ajax/libs/bodymovin/5.12.2/lottie.min.js",
  ],
  // paket yang di-host sendiri: entri + seluruh impor relatifnya (dirayapi otomatis)
  vendor: [
    { base: "https://cdn.jsdelivr.net/npm/three@0.169.0/", dest: "assets/vendor/three@0.169.0/", crawl: true,
      entries: ["build/three.module.js", ...["controls/OrbitControls.js", "loaders/DRACOLoader.js", "loaders/GLTFLoader.js", "objects/Water.js",
        "postprocessing/BokehPass.js", "postprocessing/EffectComposer.js", "postprocessing/OutputPass.js", "postprocessing/RenderPass.js",
        "postprocessing/ShaderPass.js", "postprocessing/UnrealBloomPass.js", "utils/BufferGeometryUtils.js"].map((f) => "examples/jsm/" + f)] },
    { base: "https://cdn.jsdelivr.net/npm/gsap@3.12.5/", dest: "assets/vendor/gsap@3.12.5/", crawl: true, entries: ["index.js"] },
    { base: "https://cdn.jsdelivr.net/npm/zustand@4.5.5/", dest: "assets/vendor/zustand@4.5.5/", crawl: true, entries: ["esm/vanilla.mjs"] },
    { base: "https://www.gstatic.com/draco/versioned/decoders/1.5.7/", dest: "assets/vendor/draco/1.5.7/", crawl: false,
      entries: ["draco_decoder.js", "draco_decoder.wasm", "draco_wasm_wrapper.js"] },
  ],
  importmap: {
    "https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js": "/assets/vendor/three@0.169.0/build/three.module.js",
    "https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/": "/assets/vendor/three@0.169.0/examples/jsm/",
    "https://cdn.jsdelivr.net/npm/gsap@3.12.5/index.js": "/assets/vendor/gsap@3.12.5/index.js",
    "https://cdn.jsdelivr.net/npm/zustand@4.5.5/esm/vanilla.mjs": "/assets/vendor/zustand@4.5.5/esm/vanilla.mjs",
    "https://www.gstatic.com/draco/versioned/decoders/1.5.7/": "/assets/vendor/draco/1.5.7/",
  },
  exempt: [/^https:\/\/www\.googletagmanager\.com\/gtag\/js\?/],
};

const sri = (buf) => "sha384-" + createHash("sha384").update(buf).digest("base64");
const readLock = () => (existsSync(LOCK) ? JSON.parse(readFileSync(LOCK, "utf8")) : { sri: {}, vendor: {} });

async function download(url) {
  const r = await fetch(url, { redirect: "error" });          // redirect ditolak: URL harus persis yang dipin
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
// impor relatif dalam modul ES: from './x.js' | import './x.js' | import('./x.js')
const relImports = (code) => [...code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);

async function cmdFetch() {
  const lock = { generated_at: new Date().toISOString(), sri: {}, vendor: {} };
  for (const url of MANIFEST.sri) { const b = await download(url); lock.sri[url] = sri(b); console.log("sri   ", lock.sri[url], url); }
  for (const pkg of MANIFEST.vendor) {
    const queue = [...pkg.entries], seen = new Set();
    while (queue.length) {
      const rel = posix.normalize(queue.shift());
      if (seen.has(rel)) continue; seen.add(rel);
      if (rel.startsWith("..")) throw new Error(`impor keluar dari paket: ${pkg.base}${rel}`);
      const b = await download(pkg.base + rel), out = join(ROOT, pkg.dest, rel);
      mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, b);
      lock.vendor[pkg.dest + rel] = { source: pkg.base + rel, integrity: sri(b) };
      console.log("vendor", pkg.dest + rel);
      if (pkg.crawl && /\.(m?js)$/.test(rel)) for (const r of relImports(b.toString("utf8"))) queue.push(posix.join(posix.dirname(rel), r));
    }
  }
  writeFileSync(LOCK, JSON.stringify(lock, null, 2) + "\n");
  console.log(`\nditulis: ${relative(ROOT, LOCK)} (${Object.keys(lock.sri).length} SRI, ${Object.keys(lock.vendor).length} file vendor)`);
}

// ---------- daftar file yang diperiksa/diubah
const SKIP = /^(\.git|node_modules|next|\.github|ops\/tests)(\/|$)/;
function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n), r = relative(ROOT, p);
    if (SKIP.test(r) || r.startsWith("assets/vendor")) continue;
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out); else if (/\.(html|py)$/.test(n) || /^assets\/.*\.js$/.test(r) || /^assets-signature\/.*\.js$/.test(r)) out.push(r);
  }
  return out;
}
const SCRIPT_TAG = /<script\b([^>]*?)\bsrc=(["'])(https?:\/\/[^"']+)\2([^>]*)>/gi;

function cmdApply() {
  const lock = readLock(); let changed = 0;
  if (!Object.keys(lock.sri).length) throw new Error("sri-lock.json kosong: jalankan `node ops/sri/sri.mjs fetch` dulu (butuh internet).");
  for (const f of walk(ROOT)) {
    const p = join(ROOT, f), before = readFileSync(p, "utf8"); let s = before;
    // 1) <script src> statis
    s = s.replace(SCRIPT_TAG, (all, a, q, url, b) => {
      const integ = lock.sri[url]; if (!integ) return all;
      const attrs = (a + b).replace(/\s*\bintegrity=(["'])[^"']*\1/gi, "").replace(/\s*\bcrossorigin(=(["'])[^"']*\2)?/gi, "");
      const tail = attrs.trim() ? " " + attrs.trim() : "";
      return `<script src=${q}${url}${q} integrity=${q}${integ}${q} crossorigin=${q}anonymous${q}${tail}>`;
    });
    // 2) import map + DRACO -> vendor sendiri
    for (const [from, to] of Object.entries(MANIFEST.importmap)) s = s.split(from).join(to);
    // 3) loader dinamis admin-assets.js: peta integrity di antara penanda
    s = s.replace(/\/\*SRI-LOCK\*\/[\s\S]*?\/\*\/SRI-LOCK\*\//, () => `/*SRI-LOCK*/${JSON.stringify(lock.sri)}/*/SRI-LOCK*/`);
    if (s !== before) { writeFileSync(p, s); changed++; console.log("diubah", f); }
  }
  console.log(`\n${changed} file diubah`);
}

export function audit(files = walk(ROOT), lock = readLock(), read = (f) => readFileSync(join(ROOT, f), "utf8")) {
  const problems = [];
  for (const f of files) {
    const s = read(f);
    for (const m of s.matchAll(SCRIPT_TAG)) {
      const tag = m[0], url = m[3];
      if (MANIFEST.exempt.some((re) => re.test(url))) continue;
      const integ = (tag.match(/\bintegrity=(["'])([^"']+)\1/i) || [])[2];
      if (!integ) problems.push(`${f}: <script src="${url}"> tanpa integrity`);
      else if (lock.sri[url] !== integ) problems.push(`${f}: integrity ${url} tidak cocok dengan sri-lock.json`);
      if (integ && !/\bcrossorigin=(["'])anonymous\1/i.test(tag)) problems.push(`${f}: ${url} tanpa crossorigin="anonymous"`);
    }
    for (const im of s.matchAll(/<script\s+type=["']importmap["']>([\s\S]*?)<\/script>/gi))
      for (const u of im[1].match(/https?:\/\/[^"']+/g) || []) problems.push(`${f}: import map masih menunjuk CDN ${u}`);
    for (const u of s.match(/setDecoderPath\(\s*['"]https?:\/\/[^'"]+/g) || []) problems.push(`${f}: decoder DRACO dari CDN (${u.slice(15)})`);
    if (/createElement\(\s*["']script["']\s*\)/.test(s) && /loadScript\([^)]*https?:\/\//.test(s)) {
      const map = (s.match(/\/\*SRI-LOCK\*\/([\s\S]*?)\/\*\/SRI-LOCK\*\//) || [])[1];
      let parsed = null; try { parsed = map ? JSON.parse(map) : null; } catch { /* */ }
      for (const u of s.match(/loadScript\([^)]*?["'](https?:\/\/[^"']+)["']/g) || []) {
        const url = u.match(/["'](https?:\/\/[^"']+)["']/)[1];
        if (!parsed || !parsed[url] || parsed[url] !== lock.sri[url]) problems.push(`${f}: loader dinamis ${url} tanpa integrity yang cocok`);
      }
    }
  }
  for (const [path, v] of Object.entries(lock.vendor || {})) {
    const p = join(ROOT, path);
    if (!existsSync(p)) problems.push(`vendor hilang: ${path}`);
    else if (sri(readFileSync(p)) !== v.integrity) problems.push(`vendor berubah dari hash terkunci: ${path}`);
  }
  return problems;
}

async function cmdVerifyRemote() {
  const lock = readLock(), bad = [];
  for (const [url, integ] of Object.entries(lock.sri)) { const got = sri(await download(url)); if (got !== integ) bad.push(`${url}: ${got} != ${integ}`); }
  for (const [path, v] of Object.entries(lock.vendor)) { const got = sri(await download(v.source)); if (got !== v.integrity) bad.push(`${v.source}: berubah`); }
  if (bad.length) { console.error(bad.join("\n")); process.exit(1); }
  console.log(`OK: ${Object.keys(lock.sri).length + Object.keys(lock.vendor).length} file CDN cocok dengan lock`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cmd = process.argv[2];
  if (cmd === "fetch") await cmdFetch();
  else if (cmd === "apply") cmdApply();
  else if (cmd === "verify-remote") await cmdVerifyRemote();
  else if (cmd === "check") {
    const p = audit();
    if (p.length) { console.error(p.slice(0, 60).join("\n") + (p.length > 60 ? `\n... dan ${p.length - 60} lagi` : "")); console.error(`\nSRI: ${p.length} masalah`); process.exit(1); }
    console.log("SRI: semua skrip eksternal terkunci");
  } else { console.error("pakai: fetch | apply | check | verify-remote"); process.exit(2); }
}
