// Supabase TIRUAN untuk uji e2e undangan publik: hanya RPC yang dipakai halaman. Tanpa dependensi.
// Port 54399. GET /__calls = riwayat RPC (untuk asersi), POST /__reset = kosongkan. Bukan untuk produksi.
import http from "node:http";
const calls = [];
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "apikey,authorization,content-type,x-client-info,prefer,accept-profile,content-profile,cache-control,x-upsert,x-supabase-api-version", "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS" };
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
// Pengguna tiruan untuk alur yang butuh login (dashboard, buat undangan). Token bukan JWT bertanda tangan sungguhan.
const UID = "00000000-0000-4000-8000-0000000000aa", USER = { id: UID, aud: "authenticated", role: "authenticated", email: "pelanggan@uji.test", app_metadata: { provider: "email" }, user_metadata: { full_name: "Pelanggan Uji" }, created_at: "2026-11-01T00:00:00Z" };
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const mkToken = () => { const now = Math.floor(Date.now() / 1000); return `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u({ sub: UID, aud: "authenticated", role: "authenticated", email: USER.email, aal: "aal1", iat: now, exp: now + 3600, session_id: "s-uji" })}.c2lnLXRpcnVhbg`; };
const tokens = new Set();
const session = () => { const t = mkToken(); tokens.add(t); return { access_token: t, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "refresh-uji", user: USER }; };
const authed = (req) => tokens.has(String(req.headers["authorization"] ?? "").replace(/^Bearer /i, ""));
// Undangan milik pelanggan tiruan (editor / pembayaran). ID lain = bukan milik pengguna.
const ID_DRAFT = "11111111-1111-4111-8111-111111111111", ID_PEND = "22222222-2222-4222-8222-222222222222", ID_SIG = "33333333-3333-4333-8333-333333333333", ID_INCOMPLETE = "44444444-4444-4444-8444-444444444444";
const MY_INV = {
  [ID_DRAFT]: { id: ID_DRAFT, title: "Undangan Wedding", category: "wedding", template_id: "joglo-klasik", package_type: "essential", slug: "raka-sinta", status: "draft", event_date: null, content: {}, moderation: "none", expires_at: null, guest_count: 0 },
  [ID_PEND]: { id: ID_PEND, title: "Dewi & Raka", category: "wedding", template_id: "joglo-klasik", package_type: "essential", slug: "dewi-raka", status: "menunggu_pembayaran", event_date: "2027-03-14", content: { names: { a: "Dewi", b: "Raka" } }, moderation: "none", expires_at: null, guest_count: 0 },
  [ID_SIG]: { id: ID_SIG, title: "Bali", category: "birthday", template_id: "bali-royal", package_type: "signature", slug: "ultah-bali", status: "draft", event_date: null, content: { names: { a: "Sinta" }, scene: { preset: "pura" }, camera: { speed: 3 } }, moderation: "none", expires_at: null, guest_count: 0 },
  [ID_INCOMPLETE]: { id: ID_INCOMPLETE, title: "Lengkap di klien", category: "seminar", template_id: "joglo-klasik", package_type: "essential", slug: "seminar-x", status: "draft", event_date: "2027-01-01", content: {}, moderation: "none", expires_at: null, guest_count: 0 },
};
// Manajemen tamu (undangan ID_DRAFT): state di memori, dipulihkan oleh /__reset.
const G1 = "aaaaaaaa-0000-4000-8000-000000000001", W1 = "bbbbbbbb-0000-4000-8000-000000000001", W2 = "cccccccc-0000-4000-8000-000000000001";
const freshGuests = () => [{ id: G1, invitation_id: ID_DRAFT, name: "Budi", phone: "+62812345678", token: A, sent_at: null, opened_at: "2026-11-29T01:00:00Z", open_count: 2, created_at: "2026-11-01T00:00:00Z", invitation_rsvps: { status: "hadir", pax: 2 } }];
let GUESTS = freshGuests(), PROFILE = { full_name: "Pelanggan Uji", whatsapp: "+62811111111" };
const PUB_RSVP = [{ invitation_id: ID_DRAFT, guest_name: "=cmd|'/c calc'!A1", attendance: "tidak", pax: 0, note: "Maaf", updated_at: "2026-11-28T00:00:00Z" }];
const BOOK = [{ id: W1, invitation_id: ID_DRAFT, name: "Budi", message: "Selamat ya", visible: true, created_at: "2026-11-27T00:00:00Z" }];
const PUB_WISH = [{ id: W2, invitation_id: ID_DRAFT, guest_name: "Ani", message: "<b>Bahagia</b> selalu", hidden: false, created_at: "2026-11-26T00:00:00Z" }];
const PAY = {
  "NM-ORDER-2222": { order_id: "NM-ORDER-2222", status: "pending", amount: 71200, plan_id: "essential", plan_name: "Essential", duration_days: 90, redirect_url: "https://app.sandbox.midtrans.com/snap/v4/redirection/tok-pending", invoice_number: null, invitation: { id: ID_PEND, title: "Dewi & Raka", slug: "dewi-raka", status: "menunggu_pembayaran", expires_at: null } },
  "NM-PAID-0001": { order_id: "NM-PAID-0001", status: "paid", amount: 71200, plan_id: "essential", plan_name: "Essential", duration_days: 90, paid_at: "2026-11-20T03:00:00Z", redirect_url: "https://evil.example/x", invoice_number: "INV-2026-0001", invitation: { id: ID_DRAFT, title: "Uji", slug: "uji-undangan", status: "aktif", expires_at: "2027-02-18T00:00:00Z" } },
};
const ALLOWED_KEYS = { essential: ["names", "welcome", "event", "photos", "avatars", "music", "features", "gift", "design2d", "texts", "sections", "couple", "events", "story", "accounts"], signature: ["names", "welcome", "event", "photos", "avatars", "music", "features", "gift", "scene", "camera", "anim", "cinematic", "texts", "couple", "events", "story", "accounts"] };
const readBody = (req) => new Promise((r) => { let raw = ""; req.on("data", (d) => (raw += d)); req.on("end", () => r(raw)); });
const json = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json", ...CORS }); res.end(JSON.stringify(body)); };
http.createServer((req, res) => {
  if (req.method === "OPTIONS") { res.writeHead(204, CORS); return res.end(); }
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/__health") return json(res, 200, { ok: true });
  if (u.pathname === "/__calls") return json(res, 200, calls);
  if (u.pathname === "/__reset") { calls.length = 0; GUESTS = freshGuests(); PROFILE = { full_name: "Pelanggan Uji", whatsapp: "+62811111111" }; return json(res, 200, { ok: true }); }
  if (u.pathname === "/auth/v1/token") {
    // login: selalu gagal (tidak ada pengguna di mock); email khusus memicu 429 untuk menguji pesan batas laju
    let raw = ""; req.on("data", (d) => (raw += d)); return req.on("end", () => {
      let b = {}; try { b = JSON.parse(raw || "{}"); } catch { /* abaikan */ }
      calls.push({ fn: "auth_token", args: { email: b.email ?? null, hasPassword: typeof b.password === "string" }, apikey: req.headers["apikey"] ?? null, origin: req.headers["origin"] ?? null, captcha: b.gotrue_meta_security?.captcha_token ?? null });
      if (u.searchParams.get("grant_type") === "refresh_token") return b.refresh_token === "refresh-uji" ? json(res, 200, session()) : json(res, 400, { error_code: "refresh_token_not_found", msg: "invalid" });
      if (b.email === USER.email && b.password === "rahasia-panjang-1") return json(res, 200, session());
      if (b.email === "ratelimit@uji.test") return json(res, 429, { code: 429, error_code: "over_request_rate_limit", msg: "rate limit" });
      return json(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
    });
  }
  if (u.pathname === "/auth/v1/signup") {
    let raw = ""; req.on("data", (d) => (raw += d)); return req.on("end", () => {
      let b = {}; try { b = JSON.parse(raw || "{}"); } catch { /* abaikan */ }
      calls.push({ fn: "auth_signup", args: { email: b.email ?? null, data: b.data ?? null, hasPassword: typeof b.password === "string" }, apikey: req.headers["apikey"] ?? null, origin: req.headers["origin"] ?? null, redirect: u.searchParams.get("redirect_to") });
      return json(res, 200, { id: "u-baru", email: b.email, identities: [] });
    });
  }
  if (u.pathname === "/auth/v1/recover") {
    let raw = ""; req.on("data", (d) => (raw += d)); return req.on("end", () => {
      let b = {}; try { b = JSON.parse(raw || "{}"); } catch { /* abaikan */ }
      calls.push({ fn: "auth_recover", args: { email: b.email ?? null }, origin: req.headers["origin"] ?? null, redirect: u.searchParams.get("redirect_to") });
      return json(res, 200, {});
    });
  }
  if (u.pathname === "/auth/v1/user" && req.method === "PUT") {
    let raw = ""; req.on("data", (d) => (raw += d)); return req.on("end", () => {
      let b = {}; try { b = JSON.parse(raw || "{}"); } catch { /* abaikan */ }
      calls.push({ fn: "auth_update_user", args: { passwordLength: typeof b.password === "string" ? b.password.length : null }, auth: authed(req), origin: req.headers["origin"] ?? null });
      if (!authed(req)) return json(res, 401, { code: 401, error_code: "no_authorization", msg: "no session" });
      if (b.password === "rahasia-panjang-1") return json(res, 422, { code: 422, error_code: "same_password", msg: "New password should be different from the old password." });
      return json(res, 200, USER);
    });
  }
  if (u.pathname === "/auth/v1/user" && authed(req)) return json(res, 200, USER);
  if (u.pathname === "/auth/v1/logout") { tokens.clear(); res.writeHead(204, CORS); return res.end(); }
  if (u.pathname.startsWith("/auth/v1/")) return json(res, 401, { msg: "tidak ada sesi" });
  if (u.pathname === "/rest/v1/templates") {
    calls.push({ fn: "rest_templates", args: Object.fromEntries(u.searchParams), apikey: req.headers["apikey"] ?? null });
    const want = (u.searchParams.get("slug") ?? "").replace(/^eq\./, "");
    return json(res, 200, [
      { slug: "joglo-klasik", name: "Joglo Klasik", description: "Tema jawa", thumbnail_url: "/assets/img/og-nusamora.png", package_type: "essential", categories: ["wedding"], sort: 1 },
      { slug: "bali-royal", name: "Bali Royal", description: "3D Bali", thumbnail_url: "https://evil.example/thumb.png", package_type: "signature", categories: ["wedding"], sort: 2, theme_key: "bali-royal", preview_url: "/assets-signature/invite/bali-royal/" },
    ].filter((t) => !want || t.slug === want).map((t) => (t.slug === "joglo-klasik"
      ? { ...t, categories: ["wedding", "engagement", "seminar"], capabilities: { palettes: [{ id: "sage", name: "Sage" }, { id: "gold", name: "Emas" }], fonts: ["classic", "modern"] } } : t)));
  }
  if (u.pathname === "/rest/v1/invitations") {
    calls.push({ fn: "rest_invitations", args: Object.fromEntries(u.searchParams), auth: authed(req) });
    if (!authed(req)) return json(res, 200, []);
    const id = (u.searchParams.get("id") ?? "").replace(/^eq\./, "");
    return json(res, 200, id ? (MY_INV[id] ? [MY_INV[id]] : []) : Object.values(MY_INV));
  }
  if (u.pathname === "/rest/v1/profiles") {
    return readBody(req).then((raw) => {
      calls.push({ fn: `rest_profiles_${req.method.toLowerCase()}`, args: { ...Object.fromEntries(u.searchParams), body: raw ? JSON.parse(raw) : null }, auth: authed(req) });
      if (!authed(req)) return json(res, req.method === "GET" ? 200 : 401, req.method === "GET" ? [] : { message: "unauthorized" });
      if (req.method === "PATCH") { if (u.searchParams.get("id") !== `eq.${UID}`) return json(res, 200, []); PROFILE = { ...PROFILE, ...JSON.parse(raw || "{}") }; res.writeHead(204, CORS); return res.end(); }
      return json(res, 200, [PROFILE]);
    });
  }
  {
    const own = (rows) => rows.filter((r) => r.invitation_id === (u.searchParams.get("invitation_id") ?? "").replace(/^eq\./, ""));
    const T = { "/rest/v1/invitation_guests": () => GUESTS, "/rest/v1/invitation_rsvps": () => GUESTS.filter((g) => g.invitation_rsvps).map((g) => ({ invitation_id: g.invitation_id, ...g.invitation_rsvps, message: "Siap", updated_at: "2026-11-29T00:00:00Z", invitation_guests: { name: g.name } })),
      "/rest/v1/rsvps": () => PUB_RSVP, "/rest/v1/guestbook_entries": () => BOOK, "/rest/v1/wishes": () => PUB_WISH };
    if (T[u.pathname]) { calls.push({ fn: `rest_${u.pathname.slice(9)}`, args: Object.fromEntries(u.searchParams), auth: authed(req) }); return json(res, 200, authed(req) ? own(T[u.pathname]()) : []); }
  }
  if (u.pathname === "/rest/v1/invoices") { calls.push({ fn: "rest_invoices", args: Object.fromEntries(u.searchParams), auth: authed(req) }); return json(res, 200, []); }
  if (u.pathname === "/rest/v1/payments") {
    calls.push({ fn: "rest_payments", args: Object.fromEntries(u.searchParams), auth: authed(req) });
    return json(res, 200, authed(req) ? [{ order_id: "NM-ORDER-2222", invitation_id: ID_PEND }].filter((p) => !u.searchParams.get("invitation_id") || u.searchParams.get("invitation_id") === `eq.${p.invitation_id}`) : []);
  }
  if (u.pathname.startsWith("/storage/v1/object/")) {
    return readBody(req).then((raw) => {
      const path = decodeURIComponent(u.pathname.replace(/^\/storage\/v1\/object\/(invitation-media\/)?/, ""));
      calls.push({ fn: `storage_${req.method.toLowerCase()}`, args: { path, contentType: req.headers["content-type"] ?? null, body: req.method === "DELETE" ? raw : undefined, size: raw.length }, auth: authed(req) });
      if (!authed(req)) return json(res, 403, { statusCode: "403", error: "Unauthorized", message: "unauthorized" });
      if (req.method === "DELETE") return json(res, 200, []);
      return json(res, 200, { Key: `invitation-media/${path}`, Id: "obj-1" });
    });
  }
  if (u.pathname.startsWith("/functions/v1/")) {
    return readBody(req).then((raw) => {
      let b = {}; try { b = JSON.parse(raw || "{}"); } catch { /* abaikan */ }
      const fn = u.pathname.slice(14);
      calls.push({ fn: `fn_${fn}`, args: b, auth: authed(req), origin: req.headers["origin"] ?? null });
      // kiriman tamu mesin undangan 2D: publik (kunci anon), validasi + batas laju di Edge Function sungguhan
      if (fn === "guest-submit") return json(res, 200, b.action === "rsvp" ? { ok: true, code: "ABCD-EFGH-JKLM-NPQR-STUV" } : b.action === "wish" ? { ok: true, wish: { id: "w1", name: b.name, message: b.message, attendance: b.attendance ?? null, created_at: "2026-11-30T00:00:00Z" } } : { ok: false, error: "aksi_tidak_dikenal" });
      if (!authed(req)) return json(res, 401, { error: "unauthorized" });
      if (fn === "midtrans-sync") return json(res, 200, { ok: true, status: "pending" });
      if (fn !== "midtrans-checkout") return json(res, 404, { error: "tidak_ada" });
      if (b.action === "cancel") return json(res, 200, { ok: true, status: "cancelled" });
      if (b.invitation_id === ID_INCOMPLETE) return json(res, 422, { error: "data_belum_lengkap", message: "Data undangan belum lengkap.", missing: ["Foto sampul"] });
      if (!MY_INV[b.invitation_id]) return json(res, 404, { error: "tidak_ditemukan" });
      return json(res, 200, { ok: true, order_id: "NM-NEW-0001", redirect_url: "https://app.sandbox.midtrans.com/snap/v4/redirection/tok-uji", amount: 71200, plan_id: b.plan_id });
    });
  }
  let raw = ""; req.on("data", (d) => (raw += d)); req.on("end", () => {
    const m = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(u.pathname); if (!m) return json(res, 404, { message: "tidak ada" });
    let a = {}; try { a = JSON.parse(raw || "{}"); } catch { /* abaikan */ }
    calls.push({ fn: m[1], args: a, apikey: req.headers["apikey"] ?? null, auth: authed(req) });
    const USER_ONLY = ["slug_available", "create_invitation", "set_invitation_theme", "save_invitation", "my_payment", "guest_stats", "guest_add", "guest_delete", "guest_mark_sent", "wish_set_visible", "set_wish_hidden", "wish_delete"];
    if (USER_ONLY.includes(m[1]) && !authed(req)) return json(res, 401, { code: "28000", message: "unauthorized" });
    switch (m[1]) {
      case "my_admin": return json(res, 200, null);
      case "save_invitation": {
        const inv = MY_INV[a.p_id]; if (!inv) return json(res, 400, { code: "P0001", message: "tidak_ditemukan" });
        if (inv.status !== "draft" && inv.status !== "aktif") return json(res, 400, { code: "P0001", message: "tidak_dapat_diubah" });
        if (Object.keys(a.p_content ?? {}).some((k) => !ALLOWED_KEYS[inv.package_type].includes(k))) return json(res, 400, { code: "P0001", message: "konten_tidak_sesuai_paket" });
        const pref = `http://127.0.0.1:54399/storage/v1/object/public/invitation-media/${UID}/`, ph = a.p_content?.photos ?? {};
        if ([ph.cover, ...(ph.gallery ?? [])].some((x) => x && !String(x).startsWith(pref))) return json(res, 400, { code: "P0001", message: "foto_tidak_valid" });
        return json(res, 200, new Date().toISOString());
      }
      case "my_payment": return json(res, 200, PAY[a.p_order] ?? { error: "tidak_ditemukan" });
      case "slug_available": return json(res, 200, a.p_slug === "sudah-dipakai" ? { ok: false, reason: "digunakan" } : { ok: true });
      case "create_invitation": return a.p_slug === "balapan" ? json(res, 400, { code: "P0001", message: "slug_digunakan" }) : json(res, 200, "11111111-1111-4111-8111-111111111111");
      case "set_invitation_theme": return json(res, 200, { ok: true, theme: a.p_theme });
      case "get_template_themes": return json(res, 200, (a.p_templates ?? []).includes("joglo-klasik")
        ? { "joglo-klasik": [{ slug: "klasik", name: "Klasik", description: "Ornamen jawa klasik" }, { slug: "modern", name: "Modern", description: "Garis bersih" }] } : {});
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
      case "guest_stats": return a.p_inv === ID_DRAFT ? json(res, 200, { total: GUESTS.length, terkirim: GUESTS.filter((g) => g.sent_at).length, dibuka: GUESTS.filter((g) => g.opened_at).length, rsvp: 1, hadir: 1, tidak_hadir: 0, ragu: 0, pax_hadir: 2, ucapan: 1 }) : json(res, 400, { code: "P0001", message: "bukan_pemilik" });
      case "guest_add": {
        if (a.p_inv !== ID_DRAFT) return json(res, 400, { code: "P0001", message: "bukan_pemilik" });
        if (a.p_name === "LIMIT") return json(res, 400, { code: "P0001", message: "terlalu_banyak_permintaan" });
        const id = `aaaaaaaa-0000-4000-8000-${String(GUESTS.length + 1).padStart(12, "0")}`;
        GUESTS.push({ id, invitation_id: ID_DRAFT, name: a.p_name, phone: a.p_phone, token: String(GUESTS.length + 1).repeat(32).slice(0, 32).replace(/[^0-9a-f]/g, "c"), sent_at: null, opened_at: null, open_count: 0, created_at: new Date().toISOString(), invitation_rsvps: null });
        return json(res, 200, id);
      }
      case "guest_delete": { const n = GUESTS.length; GUESTS = GUESTS.filter((g) => g.id !== a.p_guest); return n === GUESTS.length ? json(res, 400, { code: "P0001", message: "tidak_ditemukan" }) : json(res, 200, null); }
      case "guest_mark_sent": { const g = GUESTS.find((x) => x.id === a.p_guest); if (!g) return json(res, 400, { code: "P0001", message: "tidak_ditemukan" }); g.sent_at = a.p_sent ? "2026-11-30T00:00:00Z" : null; return json(res, 200, null); }
      case "wish_set_visible": case "set_wish_hidden": case "wish_delete": return json(res, 200, m[1] === "set_wish_hidden" ? true : null);
      case "list_wishes": return json(res, 200, { total: 0, items: [] });
      case "guest_open": return json(res, 200, a.p_token === A ? { name: "Budi" } : null);
      case "guest_rsvp": return a.p_token === A ? json(res, 200, true) : json(res, 200, false);
      case "guest_wish": return a.p_token === A ? (/LIMIT/.test(a.p_message || "") ? json(res, 400, { message: "terlalu_banyak_permintaan" }) : json(res, 200, true)) : json(res, 200, false);
      default: return json(res, 404, { message: "rpc tidak dikenal" });
    }
  });
}).listen(54399, "127.0.0.1", () => console.log("mock supabase di :54399"));
