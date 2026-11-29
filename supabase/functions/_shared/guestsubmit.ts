// Kiriman tamu (RSVP, ucapan, lookup kode edit RSVP) — Security Batch A (A1/A2). Runtime-agnostic (Edge + tes Node).
// * IP tidak pernah dikirim ke database: hanya SHA-256(RATE_LIMIT_SALT | scope | IP) hex. Tanpa salt -> gagal-tutup (503),
//   karena hash IPv4 tanpa salt mudah dibalik.
// * Kunci rate limit = hash IP + hash ID perangkat (acak, dari localStorage) + ID undangan; batasnya di public.guest_limits().
// * Kode edit RSVP hanya ada di badan permintaan/respons (POST, no-store); tidak pernah di URL, log, atau analytics.
import { cors } from "./handlers.ts";

export interface GuestDeps {
  env: { allowedOrigins: string[]; salt: string };
  rpc(name: string, args: Record<string, unknown>): Promise<{ data: any; error: { message: string } | null }>;
}
const MAX_BODY = 4096;
const SLUG = /^[a-z0-9][a-z0-9-]{1,79}$/i;
const DEV = /^[A-Za-z0-9_-]{16,64}$/;
// status HTTP per galat bisnis dari RPC
const STATUS: Record<string, number> = {
  terlalu_banyak_permintaan: 429, sedang_sibuk: 429, kode_tidak_valid: 403, nama_sudah_dipakai: 409, tidak_tersedia: 404,
  fitur_nonaktif: 403, batas_tercapai: 409, terlalu_panjang: 422, nama_wajib: 422, isi_wajib: 422, kehadiran_tidak_valid: 422,
  duplikat: 409, permintaan_tidak_valid: 400,
};

export function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip"); if (cf) return cf.trim();
  const xf = req.headers.get("x-forwarded-for"); if (xf) return xf.split(",")[0]!.trim();
  return "unknown";
}
export async function hashHex(salt: string, scope: string, subject: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}|${scope}|${subject}`));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}
const hdr = (req: Request, d: GuestDeps, extra: Record<string, string> = {}) =>
  ({ "Content-Type": "application/json", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", ...cors(req, d.env as any), ...extra });
const R = (req: Request, d: GuestDeps, status: number, body: unknown, extra?: Record<string, string>) => new Response(JSON.stringify(body), { status, headers: hdr(req, d, extra) });
function wait(s: number): string { return s < 90 ? `${s} detik` : `${Math.ceil(s / 60)} menit`; }

/** string opsional dengan batas panjang; undefined = tidak valid (tipe salah / terlalu panjang). */
function field(v: unknown, max: number, required = false): string | null | undefined {
  if (v === undefined || v === null || v === "") return required ? undefined : null;
  if (typeof v !== "string" || v.length > max) return undefined;
  return v;
}

export async function handleGuestSubmit(req: Request, d: GuestDeps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req, d.env as any) });
  if (req.method !== "POST") return R(req, d, 405, { ok: false, error: "metode_tidak_didukung" });
  const origin = (req.headers.get("origin") || "").replace(/\/$/, "");
  if (!origin || !d.env.allowedOrigins.includes(origin)) return R(req, d, 403, { ok: false, error: "origin_tidak_diizinkan" });
  if (!d.env.salt || d.env.salt.length < 16) { console.error("guest_submit_config: RATE_LIMIT_SALT belum diatur"); return R(req, d, 503, { ok: false, error: "layanan_belum_siap" }); }

  if (Number(req.headers.get("content-length") || 0) > MAX_BODY) return R(req, d, 413, { ok: false, error: "terlalu_besar" });
  let text = ""; try { text = await req.text(); } catch { return R(req, d, 400, { ok: false, error: "permintaan_tidak_valid" }); }
  if (text.length > MAX_BODY) return R(req, d, 413, { ok: false, error: "terlalu_besar" });
  let b: any; try { b = JSON.parse(text); } catch { return R(req, d, 400, { ok: false, error: "permintaan_tidak_valid" }); }
  if (!b || typeof b !== "object" || Array.isArray(b)) return R(req, d, 400, { ok: false, error: "permintaan_tidak_valid" });
  const action = b.action, slug = typeof b.slug === "string" ? b.slug : "";
  if (!["rsvp", "rsvp_lookup", "wish"].includes(action) || !SLUG.test(slug)) return R(req, d, 400, { ok: false, error: "permintaan_tidak_valid" });

  const ip = await hashHex(d.env.salt, "guest-ip", clientIp(req));
  // perangkat tanpa ID (klien lama / localStorage diblokir): tetap dibatasi, terikat ke IP
  const dev = await hashHex(d.env.salt, "guest-dev", typeof b.dev === "string" && DEV.test(b.dev) ? b.dev : "nodev|" + clientIp(req));

  let fn: string, args: Record<string, unknown>;
  if (action === "rsvp") {
    const name = field(b.name, 60, true), note = field(b.note, 300), att = b.attendance, code = field(b.code, 40);
    if (name === undefined || note === undefined || code === undefined) return R(req, d, 422, { ok: false, error: "terlalu_panjang" });
    if (!["hadir", "tidak", "ragu"].includes(att)) return R(req, d, 422, { ok: false, error: "kehadiran_tidak_valid" });
    const pax = Number.isInteger(b.pax) ? b.pax : 1;
    fn = "guest_rsvp_submit"; args = { p_slug: slug, p_ip: ip, p_dev: dev, p_name: name, p_attendance: att, p_pax: pax, p_note: note, p_code: code };
  } else if (action === "rsvp_lookup") {
    const code = field(b.code, 40, true);
    if (!code) return R(req, d, 422, { ok: false, error: "kode_tidak_valid" });
    fn = "guest_rsvp_lookup"; args = { p_slug: slug, p_ip: ip, p_code: code };
  } else {
    const name = field(b.name, 60, true), msg = field(b.message, 500, true);
    if (name === undefined || msg === undefined) return R(req, d, 422, { ok: false, error: "terlalu_panjang" });
    const att = ["hadir", "tidak", "ragu"].includes(b.attendance) ? b.attendance : null;
    fn = "guest_wish_submit"; args = { p_slug: slug, p_ip: ip, p_dev: dev, p_name: name, p_message: msg, p_attendance: att };
  }

  let r: { data: any; error: { message: string } | null };
  try { r = await d.rpc(fn, args); } catch { r = { data: null, error: { message: "exception" } }; }
  if (r.error || !r.data || typeof r.data !== "object") { console.warn("guest_submit_rpc_error", fn); return R(req, d, 500, { ok: false, error: "server" }); }
  const out = r.data;
  if (out.ok === true) return R(req, d, 200, out);
  const err = String(out.error || "server"), status = STATUS[err] || 400;
  if (status === 429) {
    const s = Math.max(1, Number(out.retry_after) || 60);
    return R(req, d, 429, { ok: false, error: err, retry_after: s, message: `Terlalu banyak kiriman dari jaringan ini. Coba lagi dalam ${wait(s)}.` }, { "Retry-After": String(s) });
  }
  return R(req, d, status, { ok: false, error: err });
}
