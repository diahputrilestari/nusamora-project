// Supabase TIRUAN untuk uji e2e undangan publik: hanya RPC yang dipakai halaman. Tanpa dependensi.
// Port 54399. GET /__calls = riwayat RPC (untuk asersi), POST /__reset = kosongkan. Bukan untuk produksi.
import http from "node:http";
const calls = [];
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "apikey,authorization,content-type,x-client-info,prefer,accept-profile,content-profile", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" };
const A = "a".repeat(32), B = "b".repeat(32);
const BASE = { title: "Pernikahan Uji", template_id: "romantic-garden", category: "wedding", event_date: "2027-03-14", experience: "2d", liveGuest: false, expires_at: "2027-06-01T00:00:00Z" };
const INV = {
  "uji-undangan": { ...BASE, content: { names: { a: "Dewi", b: "Raka" }, welcome: "Dengan hormat,\nkami mengundang Anda.", event: { start: "10:00", end: "12:00", tz: "WIB", venue: "Gedung Serbaguna", address: "Jl. Melati 1, Solo", maps: "https://maps.google.com/?q=solo" }, photos: { cover: "" }, features: { rsvp: true, guestbook: true } } },
  "xss-undangan": { ...BASE, content: { names: { a: "<img src=x onerror=window.__xss=1>", b: "<script>window.__xss=1</script>" }, welcome: "<b>tebal</b>", event: { venue: "<i>x</i>", maps: "javascript:window.__xss=1" }, photos: { cover: "javascript:window.__xss=1" } } },
  "foto-asing": { ...BASE, content: { names: { a: "Foto", b: "Asing" }, photos: { cover: "https://evil.example/tracker.png" } } },
  // slug yang bertabrakan dengan rute tercadang: TIDAK boleh pernah diminta oleh aplikasi
  "paket": { ...BASE, content: { names: { a: "Tidak", b: "Boleh" } } },
  "masuk": { ...BASE, content: { names: { a: "Tidak", b: "Boleh" } } },
  "tanpa-fitur": { ...BASE, content: { names: { a: "Siti" }, features: { rsvp: false, guestbook: false } } },
};
const json = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json", ...CORS }); res.end(JSON.stringify(body)); };
http.createServer((req, res) => {
  if (req.method === "OPTIONS") { res.writeHead(204, CORS); return res.end(); }
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/__health") return json(res, 200, { ok: true });
  if (u.pathname === "/__calls") return json(res, 200, calls);
  if (u.pathname === "/__reset") { calls.length = 0; return json(res, 200, { ok: true }); }
  if (u.pathname === "/auth/v1/token") {
    // login: selalu gagal (tidak ada pengguna di mock); email khusus memicu 429 untuk menguji pesan batas laju
    let raw = ""; req.on("data", (d) => (raw += d)); return req.on("end", () => {
      let b = {}; try { b = JSON.parse(raw || "{}"); } catch { /* abaikan */ }
      calls.push({ fn: "auth_token", args: { email: b.email ?? null, hasPassword: typeof b.password === "string" }, apikey: req.headers["apikey"] ?? null });
      if (b.email === "ratelimit@uji.test") return json(res, 429, { code: 429, error_code: "over_request_rate_limit", msg: "rate limit" });
      return json(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
    });
  }
  if (u.pathname === "/auth/v1/signup") {
    let raw = ""; req.on("data", (d) => (raw += d)); return req.on("end", () => {
      let b = {}; try { b = JSON.parse(raw || "{}"); } catch { /* abaikan */ }
      calls.push({ fn: "auth_signup", args: { email: b.email ?? null, data: b.data ?? null, hasPassword: typeof b.password === "string" }, apikey: req.headers["apikey"] ?? null });
      return json(res, 200, { id: "u-baru", email: b.email, identities: [] });
    });
  }
  if (u.pathname.startsWith("/auth/v1/")) return json(res, 401, { msg: "tidak ada sesi" });
  if (u.pathname === "/rest/v1/templates") {
    calls.push({ fn: "rest_templates", args: Object.fromEntries(u.searchParams), apikey: req.headers["apikey"] ?? null });
    return json(res, 200, [
      { slug: "joglo-klasik", name: "Joglo Klasik", description: "Tema jawa", thumbnail_url: "/assets/img/og-nusamora.png", package_type: "essential", categories: ["wedding"], sort: 1 },
      { slug: "bali-royal", name: "Bali Royal", description: "3D Bali", thumbnail_url: "https://evil.example/thumb.png", package_type: "signature", categories: ["wedding"], sort: 2 },
    ]);
  }
  let raw = ""; req.on("data", (d) => (raw += d)); req.on("end", () => {
    const m = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(u.pathname); if (!m) return json(res, 404, { message: "tidak ada" });
    let a = {}; try { a = JSON.parse(raw || "{}"); } catch { /* abaikan */ }
    calls.push({ fn: m[1], args: a, apikey: req.headers["apikey"] ?? null });
    switch (m[1]) {
      case "public_plans": return json(res, 200, [
        { id: "essential", name: "Essential", description: "Undangan 2D", price: 71200, base_price: 89000, discount: { name: "Diskon 20%" }, duration_days: 90, gallery_limit: 12, allow_3d: false, allow_live_guest: false, features: ["RSVP dan ucapan", "Musik latar"] },
        { id: "signature", name: "Signature", description: "Undangan 3D", price: 149000, base_price: 149000, discount: null, duration_days: 180, gallery_limit: 20, allow_3d: true, allow_live_guest: false, features: [] },
      ]);
      case "public_content_list": return json(res, 200, a.p_type === "faq"
        ? [{ title: "Berapa lama undangan aktif?", body: "Sesuai **paket**: 90-365 hari." }]
        : [{ slug: a.p_lang === "en" ? "how-to-start" : "cara-memulai", title: a.p_lang === "en" ? "How to start" : "Cara memulai", excerpt: "Ringkas", image_url: "", published_at: "2026-11-01T00:00:00Z", read_min: 2 }]);
      case "public_content": return (a.p_slug === "cara-memulai" || a.p_slug === "how-to-start")
        ? json(res, 200, { slug: a.p_slug, title: "Cara memulai", excerpt: "Ringkas", body: "## Langkah\n\nPilih [paket](/paket) lalu [klik](javascript:window.__xss=1).\n\n<script>window.__xss=1</script>\n\n- satu\n- dua", image_url: "", seo_title: "", seo_description: "", canonical_url: "", og_image_url: "", noindex: false, published_at: "2026-11-01T00:00:00Z", updated_at: "2026-11-02T00:00:00Z", alternates: [{ lang: a.p_lang === "en" ? "id" : "en", slug: a.p_lang === "en" ? "cara-memulai" : "how-to-start" }] })
        : json(res, 200, null);
      case "get_public_invitation": return json(res, 200, INV[a.p_slug] ?? { error: "tidak_tersedia" });
      case "guest_open": return json(res, 200, a.p_token === A ? { name: "Budi" } : null);
      case "guest_rsvp": return a.p_token === A ? json(res, 200, true) : json(res, 200, false);
      case "guest_wish": return a.p_token === A ? (/LIMIT/.test(a.p_message || "") ? json(res, 400, { message: "terlalu_banyak_permintaan" }) : json(res, 200, true)) : json(res, 200, false);
      default: return json(res, 404, { message: "rpc tidak dikenal" });
    }
  });
}).listen(54399, "127.0.0.1", () => console.log("mock supabase di :54399"));
