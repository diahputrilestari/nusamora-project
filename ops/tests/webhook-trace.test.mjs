// A4: jejak webhook Midtrans dibatasi dan ukurannya dipotong; verifikasi signature tidak berubah.
// RPC rl_hit ditiru dengan penghitung yang mengikuti kontrak rl_hit (allowed=false setelah batas), sama seperti
// rate-limit-handlers.test.mjs; perilaku rl_hit sungguhan diuji di SQL (security-batch-a.test.sql bagian D).
import { handleWebhook, WEBHOOK_MAX_BODY } from "../../supabase/functions/_shared/handlers.ts";
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log("PASS ", n); } else { fail++; console.log("FAIL ", n); } };
const counters = new Map(), events = [];
const deps = (over = {}) => ({ env: { serverKey: "SB-Mid-server-TEST", isProd: false, allowedOrigins: ["https://nusamora.com"] }, fetch: async () => new Response(JSON.stringify({ status_code: "404" })),
  async getUser() { return null; }, async ownsOrder() { return null; },
  async rpc(name, a) {
    if (name === "rl_hit") { const c = (counters.get(a.p_key) || 0) + 1; counters.set(a.p_key, c); return { data: c > a.p_limit ? { allowed: false, retry_after: 60 } : { allowed: true }, error: null }; }
    if (name === "log_security_event") { events.push(a); return { data: null, error: null }; }
    return { data: null, error: null }; }, ...over });
const post = (body, ip = "6.6.6.6", h = {}) => new Request("https://x.supabase.co/functions/v1/midtrans-webhook", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip, ...h }, body: typeof body === "string" ? body : JSON.stringify(body) });
const traces = () => events.filter((e) => e.p_kind === "webhook_trace");

// 1. banjir JSON rusak (400) dari satu IP: semua tetap 400, jejak maksimal 10
let codes = []; for (let i = 0; i < 40; i++) codes.push((await handleWebhook(post("{rusak"), deps())).status);
ok("JSON rusak selalu 400", codes.every((c) => c === 400));
ok("jejak 400 dibatasi 10 per IP per 10 menit", traces().length === 10);
// 2. IP lain tetap tercatat
await handleWebhook(post("{rusak", "5.5.5.5"), deps());
ok("IP lain tetap tercatat", traces().length === 11);
// 3. GET (405) juga dibatasi, berbagi kuota dengan IP yang sama
events.length = 0; counters.clear(); codes = [];
for (let i = 0; i < 15; i++) codes.push((await handleWebhook(new Request("https://x/f", { method: "GET", headers: { "cf-connecting-ip": "4.4.4.4" } }), deps())).status);
ok("GET selalu 405, jejak maksimal 10", codes.every((c) => c === 405) && traces().length === 10);
// 4. badan terlalu besar ditolak 413 tanpa dibaca
events.length = 0; counters.clear();
const big = await handleWebhook(post("x".repeat(10), "3.3.3.3", { "content-length": String(WEBHOOK_MAX_BODY + 1) }), deps());
ok("content-length > 64 KB -> 413", big.status === 413);
// 5. signature palsu: tetap 401 dan TIDAK menambah webhook_trace (sudah dicatat sebagai webhook_bad_signature)
events.length = 0; counters.clear();
const bad = await handleWebhook(post({ order_id: "NM-123456", status_code: "200", gross_amount: "100000.00", signature_key: "0".repeat(128) }), deps());
ok("signature palsu tetap 401", bad.status === 401);
ok("signature palsu tidak menghasilkan webhook_trace", traces().length === 0);
// 6. webhook bertanda tangan sah: perilaku tidak berubah (503 untuk order NM yang belum terbaca) dan SELALU dicatat
const sha = async (t) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-512", new TextEncoder().encode(t)))).map((x) => x.toString(16).padStart(2, "0")).join("");
events.length = 0; counters.clear(); codes = [];
for (let i = 0; i < 15; i++) { const b = { order_id: "NM2611070454432778D8", status_code: "200", gross_amount: "79000.00", transaction_status: "capture" }; b.signature_key = await sha(b.order_id + "200" + "79000.00" + "SB-Mid-server-TEST"); codes.push((await handleWebhook(post(b, "7.7.7.7"), deps())).status); }
ok("webhook sah: status tetap 503 (Midtrans mengirim ulang)", codes.every((c) => c === 503));
ok("webhook sah selalu dicatat, tidak terkena batas jejak", traces().length === 15);
// 7. isi jejak dipotong (webhook bertanda tangan sah dengan field panjang), tanpa signature/Server Key
events.length = 0; counters.clear();
{ const b = { order_id: "NM2611070454432778D8", status_code: "2".repeat(50), gross_amount: "79000.00", transaction_status: "B".repeat(500) };
  b.signature_key = await sha(b.order_id + b.status_code + b.gross_amount + "SB-Mid-server-TEST");
  await handleWebhook(post(b, "2.2.2.2", { "user-agent": "U".repeat(900) }), deps()); }
const t = traces()[0]?.p_detail || {};
ok("field jejak dipotong (tx 24, sc 8, ua 60)", t.tx?.length === 24 && t.sc?.length === 8 && t.ua?.length === 60 && t.order === "NM2611070454432778D8");
ok("jejak tidak memuat signature/Server Key", !JSON.stringify(events).includes("SB-Mid") && !JSON.stringify(events).includes("signature_key"));
console.log(`\n${pass} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
