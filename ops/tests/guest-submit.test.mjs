// Uji integrasi Edge Function guest-submit (A1/A2) TERHADAP POSTGRES SUNGGUHAN (bukan mock RPC):
// handler Node -> psql (role service_role) -> guest_rsvp_submit / guest_wish_submit / rl_hit asli.
// Jalankan: DB_URL=postgres://... node --experimental-strip-types ops/tests/guest-submit.test.mjs
// Hanya untuk DB lokal/CI (shim Supabase + backend/security-batch-a.sql). Menolak berjalan ke host *.supabase.co.
import { execFileSync } from "node:child_process";
import { handleGuestSubmit, hashHex } from "../../supabase/functions/_shared/guestsubmit.ts";

const DB = process.env.DB_URL;
if (!DB) { console.error("DB_URL wajib (Postgres lokal/CI). Tes tidak dilewati diam-diam."); process.exit(2); }
if (/supabase\.(co|com)/i.test(DB)) { console.error("Menolak menjalankan tes mutasi ke Supabase sungguhan."); process.exit(2); }

let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log("PASS ", n); } else { fail++; console.log("FAIL ", n); } };
const psql = (sql, vars = {}) => execFileSync("psql", [DB, "-v", "ON_ERROR_STOP=1", "-At", "-q", ...Object.entries(vars).flatMap(([k, v]) => ["-v", `${k}=${v}`])], { input: sql, encoding: "utf8" }).trim();   // stdin: psql mengutip :'var' (tanpa interpolasi string)
const sqlLog = [];
const SIG = {
  guest_rsvp_submit: ["p_slug", "p_ip", "p_dev", "p_name", "p_attendance", "p_pax:int", "p_note", "p_code"],
  guest_rsvp_lookup: ["p_slug", "p_ip", "p_code"],
  guest_wish_submit: ["p_slug", "p_ip", "p_dev", "p_name", "p_message", "p_attendance"],
};
const realRpc = async (name, args) => {
  sqlLog.push([name, args]);
  const cols = SIG[name].map((s) => { const [k, t] = s.split(":"); return `${k} => (j->>'${k}')${t ? "::" + t : ""}`; }).join(", ");
  // argumen dilewatkan sebagai satu JSON lewat variabel psql (dikutip oleh psql) — tanpa interpolasi string SQL
  const out = psql(`set role service_role; select public.${name}(${cols})::text from (select :'j'::jsonb j) x;`, { j: JSON.stringify(args) });
  return { data: JSON.parse(out.split("\n").pop()), error: null };
};
const SALT = "uji-salt-lokal-0123456789";
const deps = (over = {}) => ({ env: { allowedOrigins: ["https://nusamora.com"], salt: SALT, ...(over.env || {}) }, rpc: over.rpc || realRpc });
const req = (body, o = {}) => new Request("https://x.supabase.co/functions/v1/guest-submit", {
  method: o.method || "POST", headers: { "content-type": "application/json", origin: o.origin ?? "https://nusamora.com", "cf-connecting-ip": o.ip || "203.0.113.7", ...(o.h || {}) },
  body: o.method === "GET" || o.method === "OPTIONS" ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
const call = async (body, o) => { const r = await handleGuestSubmit(req(body, o), deps(o?.deps)); return { s: r.status, h: r.headers, j: await r.json().catch(() => null) }; };

// ---------- fixture (dibersihkan di akhir)
const SLUG = "uji-gs-" + Date.now().toString(36), UID = crypto.randomUUID(), INV = crypto.randomUUID();
psql(`insert into auth.users (id, email) values (:'u', 'gs@uji.local');
      insert into public.invitations (id, user_id, title, status, slug, plan_id, package_type, expires_at, content) values (:'i', :'u', 'GS', 'aktif', :'s', 'essential', 'essential', now() + interval '1 day', '{}');
      delete from public.security_config where key = 'guest_rate_limits';`, { u: UID, i: INV, s: SLUG });

try {
  const D1 = "dev-aaaaaaaaaaaaaaaaaaaa", D2 = "dev-bbbbbbbbbbbbbbbbbbbb";
  // ---- penolakan di gerbang (tanpa menyentuh DB)
  let r = await call({ action: "rsvp", slug: SLUG, name: "A", attendance: "hadir" }, { origin: "https://evil.example" });
  ok("origin asing -> 403", r.s === 403);
  r = await call({ action: "rsvp", slug: SLUG, name: "A", attendance: "hadir" }, { origin: "" }); ok("tanpa origin (skrip) -> 403", r.s === 403);
  r = await call(null, { method: "GET" }); ok("GET -> 405", r.s === 405);
  r = await call("x".repeat(5000)); ok("badan > 4 KB -> 413", r.s === 413);
  r = await call("{rusak"); ok("JSON rusak -> 400", r.s === 400);
  r = await call({ action: "hapus", slug: SLUG }); ok("aksi tidak dikenal -> 400", r.s === 400);
  r = await call({ action: "rsvp", slug: "../x", name: "A", attendance: "hadir" }); ok("slug tidak valid -> 400", r.s === 400);
  r = await call({ action: "rsvp", slug: SLUG, name: "n".repeat(61), attendance: "hadir", dev: D1 }); ok("nama > 60 -> 422 terlalu_panjang", r.s === 422 && r.j.error === "terlalu_panjang");
  r = await call({ action: "wish", slug: SLUG, name: "A", message: "m".repeat(501), dev: D1 }); ok("ucapan > 500 -> 422", r.s === 422);
  r = await call({ action: "rsvp", slug: SLUG, name: { x: 1 }, attendance: "hadir", dev: D1 }); ok("tipe field salah -> 422", r.s === 422);
  r = await call({ action: "rsvp", slug: SLUG, name: "A", attendance: "hadir" }, { deps: { env: { salt: "" } } }); ok("tanpa RATE_LIMIT_SALT -> 503 gagal-tutup (IP tidak di-hash lemah)", r.s === 503);
  r = await handleGuestSubmit(new Request("https://x/f", { method: "OPTIONS", headers: { origin: "https://evil.example" } }), deps());
  ok("preflight origin asing tanpa Allow-Origin", r.status === 204 && !r.headers.get("access-control-allow-origin"));

  // ---- RSVP + kode edit (DB sungguhan)
  sqlLog.length = 0;
  r = await call({ action: "rsvp", slug: SLUG, name: "Budi", attendance: "hadir", pax: 3, dev: D1 });
  const code = r.j?.code;
  ok("RSVP pertama -> 200 + kode edit", r.s === 200 && /^[2-9A-HJ-NP-Z]{4}(-[2-9A-HJ-NP-Z]{4}){4}$/.test(code || ""));
  ok("respons no-store (kode tidak di-cache)", r.h.get("cache-control") === "no-store");
  ok("IP mentah tidak dikirim ke DB, hanya hash 64 hex", sqlLog.length === 1 && !JSON.stringify(sqlLog).includes("203.0.113.7") && /^[0-9a-f]{64}$/.test(sqlLog[0][1].p_ip));
  ok("ID perangkat mentah tidak dikirim ke DB", !JSON.stringify(sqlLog).includes(D1));
  ok("hash IP sesuai salt+scope (deterministik)", sqlLog[0][1].p_ip === await hashHex(SALT, "guest-ip", "203.0.113.7"));
  ok("DB hanya menyimpan hash kode", psql(`select count(*) from public.rsvps where invitation_id = :'i' and edit_token_hash ~ '^[0-9a-f]{64}$' and edit_token_hash <> :'c'`, { i: INV, c: code }) === "1");
  r = await call({ action: "rsvp", slug: SLUG, name: "budi", attendance: "tidak", dev: D2 }, { ip: "198.51.100.9" });
  ok("ambil alih dengan nama sama -> 409 nama_sudah_dipakai", r.s === 409 && r.j.error === "nama_sudah_dipakai");
  ok("data asli tidak berubah", psql(`select attendance || pax from public.rsvps where invitation_id = :'i'`, { i: INV }) === "hadir3");
  r = await call({ action: "rsvp_lookup", slug: SLUG, code: code.toLowerCase() }, { ip: "198.51.100.9" });
  ok("lookup kode dari perangkat lain -> data untuk prefill", r.s === 200 && r.j.rsvp?.name === "Budi");
  r = await call({ action: "rsvp", slug: SLUG, name: "Budi", attendance: "ragu", pax: 1, code, dev: D2 }, { ip: "198.51.100.9" });
  ok("edit dengan kode -> 200 updated", r.s === 200 && r.j.updated === true && !r.j.code);
  r = await call({ action: "rsvp", slug: SLUG, name: "Budi", attendance: "tidak", code: "AAAA-BBBB-CCCC-DDDD-EEEE", dev: D2 }, { ip: "198.51.100.9" });
  ok("kode salah -> 403 kode_tidak_valid", r.s === 403 && r.j.error === "kode_tidak_valid");

  // ---- rate limit sungguhan: 4 ucapan/10 menit per perangkat per undangan -> 429 + Retry-After
  const st = [];
  for (let k = 1; k <= 5; k++) st.push((await call({ action: "wish", slug: SLUG, name: "W" + k, message: "Selamat " + k, dev: D1 }, { ip: "192.0.2.50" })).s);
  ok("ucapan 1-4 diterima, ke-5 -> 429", st.slice(0, 4).every((x) => x === 200) && st[4] === 429);
  r = await call({ action: "wish", slug: SLUG, name: "W6", message: "x", dev: D1 }, { ip: "192.0.2.50" });
  ok("429 membawa Retry-After dan pesan ramah", r.s === 429 && Number(r.h.get("retry-after")) > 0 && /Coba lagi/.test(r.j.message));
  r = await call({ action: "wish", slug: SLUG, name: "Tamu lain", message: "Bahagia selalu", dev: D2 }, { ip: "192.0.2.50" });
  ok("tamu lain di jaringan yang sama tidak ikut terblokir", r.s === 200);
  // banjir dari satu IP dengan ID perangkat dipalsukan
  let acc = 0;
  for (let k = 0; k < 40; k++) { const x = await call({ action: "wish", slug: SLUG, name: "S" + k, message: "spam " + k, dev: "fake-dev-" + String(k).padStart(10, "0") }, { ip: "192.0.2.99" }); if (x.s === 200) acc++; }
  ok("ID perangkat palsu tidak melewati batas per IP (maks 20 diterima dari 40)", acc <= 20 && acc >= 10);
  ok("rate_limits tidak menyimpan IP mentah", psql(`select count(*) from public.rate_limits where key like '%192.0.2%' or key like '%203.0.113%'`) === "0");
} finally {
  psql(`delete from public.invitations where id = :'i'; delete from auth.users where id = :'u'; delete from public.rate_limits where key like 'guest:%';`, { i: INV, u: UID });
}
console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
