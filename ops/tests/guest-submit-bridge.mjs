// Jembatan uji UI: menjalankan handler Edge guest-submit SUNGGUHAN terhadap Postgres lokal untuk satu permintaan.
// stdin: {"ip": "...", "origin": "...", "body": "<json string>"}  ->  stdout: {"status": n, "body": "..."}
// Hanya untuk DB lokal/CI; menolak host *.supabase.co.
import { execFileSync } from "node:child_process";
import { handleGuestSubmit } from "../../supabase/functions/_shared/guestsubmit.ts";
const DB = process.env.DB_URL;
if (!DB || /supabase\.(co|com)/i.test(DB)) { console.error("DB_URL lokal wajib"); process.exit(2); }
const SIG = {
  guest_rsvp_submit: ["p_slug", "p_ip", "p_dev", "p_name", "p_attendance", "p_pax:int", "p_note", "p_code"],
  guest_rsvp_lookup: ["p_slug", "p_ip", "p_code"],
  guest_wish_submit: ["p_slug", "p_ip", "p_dev", "p_name", "p_message", "p_attendance"],
};
async function rpc(name, args) {
  const cols = SIG[name].map((s) => { const [k, t] = s.split(":"); return `${k} => (j->>'${k}')${t ? "::" + t : ""}`; }).join(", ");
  const out = execFileSync("psql", [DB, "-v", "ON_ERROR_STOP=1", "-At", "-q", "-v", "j=" + JSON.stringify(args)],
    { input: `set role service_role; select public.${name}(${cols})::text from (select :'j'::jsonb j) x;`, encoding: "utf8" }).trim();
  return { data: JSON.parse(out.split("\n").pop()), error: null };
}
let raw = ""; for await (const c of process.stdin) raw += c;
const inp = JSON.parse(raw);
const res = await handleGuestSubmit(new Request("https://local.test/functions/v1/guest-submit", { method: "POST",
  headers: { "content-type": "application/json", origin: inp.origin, "cf-connecting-ip": inp.ip || "203.0.113.20" }, body: inp.body }),
  { env: { allowedOrigins: [inp.origin], salt: "uji-salt-lokal-0123456789" }, rpc });
process.stdout.write(JSON.stringify({ status: res.status, body: await res.text() }));
