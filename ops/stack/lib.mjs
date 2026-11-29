// Pustaka uji terhadap stack Supabase NYATA (lokal via `supabase start` di CI, atau staging berbasis env).
// Env: SUPABASE_URL (API), SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_DB_URL, ORIGIN (default http://localhost)
import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
export const env = (k, d) => { const v = process.env[k] ?? d; if (v === undefined) { console.error("env wajib:", k); process.exit(2); } return v; };
export const URL_ = env("SUPABASE_URL").replace(/\/$/, ""), ANON = env("SUPABASE_ANON_KEY"), SERVICE = env("SUPABASE_SERVICE_ROLE_KEY");
export const ORIGIN = env("ORIGIN", "http://localhost");
// CAPTCHA Auth (Turnstile): bila lingkungan mewajibkannya, klien sungguhan mengirim token. CAPTCHA_TOKEN diisi workflow staging
// dengan token uji Cloudflare (hanya diterima bila proyek memakai SECRET uji Turnstile). Kosong = tidak dikirim (stack lokal).
export const CAPTCHA_TOKEN = process.env.CAPTCHA_TOKEN || "";
export const cap = (o = {}) => (CAPTCHA_TOKEN ? { ...o, captchaToken: CAPTCHA_TOKEN } : o);
export const mk = (key = ANON) => createClient(URL_, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
export const svc = mk(SERVICE);
// ---- TOTP (RFC 6238, SHA-1, 30 dtk, 6 digit)
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function b32(s) { let bits = ""; for (const c of s.replace(/=+$/, "").toUpperCase()) bits += B32.indexOf(c).toString(2).padStart(5, "0"); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); }
export function totp(secret, t = Date.now()) { const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(Math.floor(t / 30000))); const h = createHmac("sha1", b32(secret)).update(c).digest(); const o = h[19] & 15; return String(((h.readUInt32BE(o) & 0x7fffffff) % 1000000)).padStart(6, "0"); }
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// kode TOTP tidak boleh dipakai ulang dalam jendela yang sama pada GoTrue: tunggu jendela berikutnya bila perlu
let lastWindow = 0; export async function freshCode(secret) { let w = Math.floor(Date.now() / 30000); if (w <= lastWindow) { await sleep((w + 1) * 30000 - Date.now() + 500); w = Math.floor(Date.now() / 30000); } lastWindow = w; return totp(secret); }
export const jwtClaims = (t) => JSON.parse(Buffer.from(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString());
// ---- pelaporan
mkdirSync("stack-results", { recursive: true });
const tag = process.argv[1].split("/").pop().replace(".mjs", "");
export const results = [];
export function check(name, cond, detail = "") { results.push({ name, ok: !!cond, detail: String(detail).slice(0, 300) }); console.log((cond ? "PASS " : "FAIL ") + name + (cond || !detail ? "" : "  -> " + String(detail).slice(0, 300))); return !!cond; }
export function info(name, data) { results.push({ name, info: data }); console.log("INFO ", name, JSON.stringify(data)); }
export function finish() { const f = results.filter((r) => r.ok === false).length; appendFileSync(`stack-results/${tag}.json`, JSON.stringify({ tag, at: new Date().toISOString(), failed: f, results }, null, 1)); console.log(f ? `GAGAL ${f}` : `SEMUA LULUS (${results.filter((r) => r.ok).length})`); process.exit(f ? 1 : 0); }
export async function mkUser(email, password, meta = {}) { const r = await svc.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: meta }); if (r.error) throw new Error("createUser " + email + ": " + r.error.message); return r.data.user; }
export async function login(email, password) { const c = mk(); const r = await c.auth.signInWithPassword({ email, password, options: cap() }); if (r.error) throw new Error("login " + email + ": " + r.error.message); return { c, session: r.data.session, token: r.data.session.access_token }; }
export async function enrollTotp(c, name = "uji") { const e = await c.auth.mfa.enroll({ factorType: "totp", friendlyName: name + "-" + Math.random().toString(36).slice(2, 7) }); if (e.error) throw new Error("enroll: " + e.error.message); const v = await c.auth.mfa.challengeAndVerify({ factorId: e.data.id, code: await freshCode(e.data.totp.secret) }); if (v.error) throw new Error("verify: " + v.error.message); return { factorId: e.data.id, secret: e.data.totp.secret }; }
export async function elevate(c, factor) { const v = await c.auth.mfa.challengeAndVerify({ factorId: factor.factorId, code: await freshCode(factor.secret) }); if (v.error) throw new Error("elevate: " + v.error.message); const s = await c.auth.getSession(); return s.data.session.access_token; }
export async function fn(name, token, body, extra = {}) { const r = await fetch(`${URL_}/functions/v1/${name}`, { method: "POST", headers: { "Content-Type": "application/json", apikey: ANON, Origin: ORIGIN, ...(token ? { Authorization: "Bearer " + token } : {}), ...extra }, body: JSON.stringify(body) }); let j = null; try { j = await r.json(); } catch {} return { status: r.status, body: j, headers: r.headers }; }
// ---- isolasi & pembersihan (uji berjalan di stack bersama dan di staging yang dipakai berulang)
// Semua akun buatan harness memakai domain non-routable ini; tidak pernah dipakai pengguna sungguhan.
export const TEST_DOMAIN = "@uji.nusamora.test";
const isTestEmail = (e) => typeof e === "string" && e.toLowerCase().endsWith(TEST_DOMAIN);
async function allUsers() {
  const out = []; for (let page = 1; page < 200; page++) {
    const r = await svc.auth.admin.listUsers({ page, perPage: 1000 }); if (r.error) throw new Error("listUsers: " + r.error.message);
    out.push(...r.data.users); if (r.data.users.length < 1000) break;
  } return out;
}
/**
 * Keadaan admin di lingkungan sebelum uji MFA: admin uji sisa run/uji lain dinonaktifkan (bukan dihapus; email domain uji),
 * admin SUNGGUHAN tanpa faktor MFA terverifikasi dihitung (tidak disentuh). Tidak mencetak email admin sungguhan.
 * Dibaca langsung dari database (admin_users + auth.users + auth.mfa_factors): akun yang dibuat uji SQL lewat INSERT langsung
 * tidak selalu muncul di Admin API GoTrue, sehingga email-nya tidak bisa diandalkan dari sana.
 */
export async function prepareAdminsForMfaTest() {
  const db = process.env.SUPABASE_DB_URL || process.env.DB_URL;
  if (!db) throw new Error("SUPABASE_DB_URL/DB_URL wajib untuk memeriksa admin sebelum uji MFA");
  const { execFileSync } = await import("node:child_process");
  const out = execFileSync("psql", [db, "-X", "-v", "ON_ERROR_STOP=1", "-Atc",
    "select a.user_id || '|' || coalesce(lower(u.email), '') || '|' || exists (select 1 from auth.mfa_factors f where f.user_id = a.user_id and f.status = 'verified') " +
    "from public.admin_users a left join auth.users u on u.id = a.user_id where a.active"], { encoding: "utf8" });
  const rows = out.split("\n").filter(Boolean).map((l) => { const [id, email, fac] = l.split("|"); return { id, test: isTestEmail(email), factor: fac === "t" }; });
  const stale = rows.filter((r) => r.test).map((r) => r.id);
  if (stale.length) { const r = await svc.from("admin_users").update({ active: false }).in("user_id", stale); if (r.error) throw new Error("nonaktifkan admin uji lama: " + r.error.message); }
  const real = rows.filter((r) => !r.test);
  return { adminUjiLamaDinonaktifkan: stale.length, adminSungguhanAktif: real.length, adminSungguhanTanpaFaktor: real.filter((r) => !r.factor).length };
}
export async function snapshotSecurity() {
  const r = await svc.from("security_settings").select("key,value").in("key", ["admin_mfa_required", "admin_password_policy_required"]);
  if (r.error) throw new Error("security_settings: " + r.error.message); return r.data;
}
export async function restoreSecurity(rows) {
  for (const { key, value } of rows) { const r = await svc.from("security_settings").update({ value }).eq("key", key); if (r.error) throw new Error("pulihkan " + key + ": " + r.error.message); }
  const now = await snapshotSecurity(); return rows.every((x) => JSON.stringify(now.find((y) => y.key === x.key)?.value) === JSON.stringify(x.value));
}
/** Hapus akun buatan run ini (hanya domain uji; admin_users ikut terhapus lewat ON DELETE CASCADE). */
export async function deleteTestUsers(ids) {
  let deleted = 0; const failed = [];
  const email = new Map((await allUsers()).map((u) => [u.id, u.email]));
  for (const id of ids) {
    if (!email.has(id)) continue;
    if (!isTestEmail(email.get(id))) { failed.push(id + ":bukan-akun-uji"); continue; }
    const r = await svc.auth.admin.deleteUser(id); if (r.error) failed.push(id + ":" + r.error.message); else deleted++;
  } return { deleted, failed };
}
/** Semua akun domain uji dengan cap waktu run ini. */
export async function testUserIdsWithStamp(stamp) { return (await allUsers()).filter((u) => isTestEmail(u.email) && u.email.includes("." + stamp + "@")).map((u) => u.id); }
/**
 * Pengaman setelan keamanan untuk uji yang mengubahnya sementara. Snapshot disimpan di security_events SEBELUM setelan
 * diubah; bila run sebelumnya terputus (dibatalkan/timeout sehingga finally tidak jalan), snapshot terbuka itu yang dipakai
 * dan dipulihkan dulu, sehingga keadaan "penegakan dimatikan uji" tidak pernah tercatat sebagai nilai awal.
 */
const SNAP_OPEN = "uji_setelan_snapshot", SNAP_DONE = "uji_setelan_selesai";
const validSnap = (rows) => Array.isArray(rows) && rows.length === 2 && rows.every((r) => ["admin_mfa_required", "admin_password_policy_required"].includes(r?.key) && typeof r.value === "boolean");
export async function beginSecurityGuard(tag) {
  const last = await svc.from("security_events").select("id,kind,detail").in("kind", [SNAP_OPEN, SNAP_DONE]).eq("actor", tag).order("id", { ascending: false }).limit(1);
  if (last.error) throw new Error("security_events: " + last.error.message);
  let rows, recovered = false;
  if (last.data?.[0]?.kind === SNAP_OPEN && validSnap(last.data[0].detail?.settings)) {
    rows = last.data[0].detail.settings; recovered = true;
    if (!(await restoreSecurity(rows))) throw new Error("gagal memulihkan setelan dari run yang terputus");
  } else rows = await snapshotSecurity();
  if (!validSnap(rows)) throw new Error("setelan keamanan tidak lengkap: " + JSON.stringify(rows));
  const ins = await svc.from("security_events").insert({ kind: SNAP_OPEN, actor: tag, detail: { settings: rows, recovered } });
  if (ins.error) throw new Error("catat snapshot: " + ins.error.message);
  return { rows, recovered };
}
export async function endSecurityGuard(tag, rows) {
  const ok = await restoreSecurity(rows);
  if (ok) { const r = await svc.from("security_events").insert({ kind: SNAP_DONE, actor: tag, detail: {} }); if (r.error) return false; }
  return ok;
}
