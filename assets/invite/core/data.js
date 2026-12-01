/* NusaMora Invite 2D — lapisan data.
   Mengambil undangan dari Supabase (REST/RPC, tanpa SDK agar ringan saat dibuka dari WhatsApp),
   lalu menormalkan `invitations.content` (jsonb dari editor) menjadi view model yang dipakai template.
   Tidak ada konten undangan yang ditulis di sini; DEMO hanya dipakai untuk pratinjau template. */
(function (w) {
  "use strict";
  var C = w.NM_CONFIG || {};
  var BASE = (C.SUPABASE_URL || "").replace(/\/$/, ""), KEY = C.SUPABASE_ANON_KEY || "";
  var TZ = { WIB: "+07:00", WITA: "+08:00", WIT: "+09:00" };
  var TRACKS = { "we-are": "/live/audio/paulyudin-romantic-wedding-song.mp3", "paulyudin-romantic-wedding-song": "/live/audio/paulyudin-romantic-wedding-song.mp3", "andriig-wedding-music": "/live/audio/andriig-wedding-music.mp3", "leberch-love-song": "/live/audio/leberch-love-song.mp3", "strainsofpoise-bollymoon-light": "/live/audio/strainsofpoise-bollymoon-light.mp3", "ejah-happy-birthday-1": "/live/audio/ejah-happy-birthday-1.mp3", "ejah-happy-birthday-2": "/live/audio/ejah-happy-birthday-2.mp3", "ejah-happy-birthday-3": "/live/audio/ejah-happy-birthday-3.mp3", "leberch-happy-birthday": "/live/audio/leberch-happy-birthday.mp3", "nastelbom-happy-birthday-1": "/live/audio/nastelbom-happy-birthday-1.mp3", "nastelbom-happy-birthday-2": "/live/audio/nastelbom-happy-birthday-2.mp3", "atlasaudio-birthday": "/live/audio/atlasaudio-birthday.mp3" };
  var RESERVED = /^(undangan|admin|akun|masuk|daftar|template|buat|editor|pembayaran|paket|preview|index|lupa-password|atur-password|live|assets|docs|backend|supabase)$/;

  function str(v, n) { v = v == null ? "" : String(v).trim(); return n ? v.slice(0, n) : v; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function okUrl(u) { u = str(u); return /^https:\/\//i.test(u) || /^\/(?!\/)/.test(u) ? u : ""; }
  /* A3: foto hanya dari path relatif situs sendiri atau Storage Supabase proyek ini (HTTPS, tanpa kredensial/port).
     URL foto dari host lain diabaikan (tidak dimuat), sehingga konten undangan tidak bisa memicu permintaan ke host asing. */
  function photoUrl(u) {
    u = str(u, 600); if (!u) return "";
    if (/^\/(?!\/)/.test(u)) return /(^|\/)\.\.(\/|$)|[\\#]/.test(u) ? "" : u;
    try {
      var x = new URL(u), b = new URL(BASE);
      if (x.protocol !== "https:" || x.username || x.password || x.port || x.host !== b.host || x.pathname.indexOf("/storage/v1/object/") !== 0) return "";
      return x.href;
    } catch (e) { return ""; }
  }
  function ig(h) { h = str(h).replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/.*$/, ""); return /^[A-Za-z0-9._]{1,30}$/.test(h) ? h : ""; }

  /* ---------- akses Supabase ---------- */
  function headers(token) { var h = { apikey: KEY, "Content-Type": "application/json" }; h.Authorization = "Bearer " + (token || KEY); return h; }
  function rpc(fn, body, token) {
    if (!BASE || !KEY) return Promise.reject(new Error("config"));
    return fetch(BASE + "/rest/v1/rpc/" + fn, { method: "POST", headers: headers(token), body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j && (j.message || j.error)) || "http_" + r.status); return j; }); });
  }
  /* sesi pemilik (dibuat supabase-js di dashboard) untuk mode pratinjau draft */
  function ownerToken() {
    try {
      var ref = (BASE.match(/^https?:\/\/([^.\/:]+)/) || [])[1]; if (!ref) return "";
      var s = JSON.parse(localStorage.getItem("sb-" + ref + "-auth-token") || "null");
      if (s && s.currentSession) s = s.currentSession;
      return s && s.access_token && (!s.expires_at || s.expires_at * 1000 > Date.now()) ? s.access_token : "";
    } catch (e) { return ""; }
  }

  /* ---------- normalisasi content -> view model ---------- */
  function normalize(raw, meta) {
    /* Kunci editor paket Essential: texts (opening, quote, quoteSource, closing), design2d.theme, sections (gallery, map), gift.address.
       Kunci lama (welcome, quote, closing, theme, giftAddress) tetap dibaca untuk undangan yang sudah ada. */
    var c = raw || {}, names = c.names || {}, cp = c.couple || {}, ph = c.photos || {}, ev = c.event || {}, ft = c.features || {};
    var tx = c.texts || {}, dz = c.design2d || {}, sc = c.sections || {}, gf = c.gift || {};
    var cat = meta.category || "wedding", isCouple = cat === "wedding" || cat === "engagement";
    var bride = { nick: str(names.a, 80), full: str((cp.bride || {}).full, 120) || str(names.a, 80), parents: str((cp.bride || {}).parents, 200), ig: ig((cp.bride || {}).ig), photo: photoUrl(ph.bride), sex: !isCouple && (cp.bride || {}).sex === "m" ? "m" : "f" };
    var groom = { nick: str(names.b, 80), full: str((cp.groom || {}).full, 120) || str(names.b, 80), parents: str((cp.groom || {}).parents, 200), ig: ig((cp.groom || {}).ig), photo: photoUrl(ph.groom), sex: "m" };
    var groomFirst = cp.order !== "wanita";
    var people = isCouple ? (groomFirst ? [groom, bride] : [bride, groom]) : [bride];
    var roles = isCouple ? (groomFirst ? ["Mempelai Pria", "Mempelai Wanita"] : ["Mempelai Wanita", "Mempelai Pria"]) : [""];
    people.forEach(function (p, i) { p.role = roles[i]; });
    var pair = people.filter(function (p) { return p.nick; }).map(function (p) { return p.nick; });

    var baseDate = str(meta.event_date), mainTz = TZ[ev.tz] ? ev.tz : "WIB";
    function evt(e, name) { return { name: str(e.name, 60) || name || "", date: str(e.date) || baseDate, start: str(e.start, 5), end: str(e.end, 5), tz: TZ[e.tz] ? e.tz : mainTz, venue: str(e.venue, 120), address: str(e.address, 400), maps: okUrl(e.maps) }; }
    // acara utama (event + event_date, wajib saat publikasi) lalu acara tambahan (events[])
    var events = (baseDate || str(ev.venue) ? [evt(ev, isCouple ? "Resepsi" : "Acara")] : []).concat(arr(c.events).map(function (e) { return evt(e || {}, "Acara"); }).filter(function (e) { return e.venue || e.start || e.name !== "Acara"; }));
    events.forEach(function (e) { e.at = when(e.date, e.start, e.tz); e.until = e.end ? when(e.date, e.end, e.tz) : null; });

    var EW = /gopay|ovo|dana|shopee|linkaja|jenius|sakuku|i\.?saku|flip/i;
    function acct(a) { a = a || {}; var b = str(a.bank, 40); return { type: a.type === "ewallet" || EW.test(b) ? "ewallet" : "bank", bank: b, number: str(a.number, 40), holder: str(a.holder, 80) }; }
    var accounts = [acct(c.gift)].concat(arr(c.accounts).map(acct)).filter(function (a) { return a.number; });

    var story = arr(c.story).map(function (s) { s = s || {}; return { date: str(s.date, 40), title: str(s.title, 80), text: str(s.text, 600), photo: photoUrl(s.photo) }; }).filter(function (s) { return s.title || s.text; });
    var gallery = sc.gallery === false ? [] : arr(ph.gallery).map(function (g) { return photoUrl(g); }).filter(Boolean);
    if (sc.map === false) events.forEach(function (e) { e.maps = ""; });
    var giftAddress = str(gf.address, 300) || str(c.giftAddress, 300), theme = str(dz.theme) || str(c.theme);
    var music = c.music || {};
    /* Dress Code (editor): hanya tampil bila diaktifkan dan ada isinya. Teks di-escape saat dirender; warna wajib #RRGGBB. */
    var dr = c.dresscode || {}, drPal = arr(dr.palette).slice(0, 6).map(function (x) { x = x || {}; var col = String(x.color || ""); return /^#[0-9a-fA-F]{6}$/.test(col) ? { name: str(x.name, 24), color: col } : null; }).filter(Boolean);
    var dress = dr.enabled === true && (str(dr.title, 60) || str(dr.note, 300) || str(dr.men, 200) || str(dr.women, 200) || str(dr.avoid, 200) || drPal.length)
      ? { title: str(dr.title, 60), note: str(dr.note, 300), men: str(dr.men, 200), women: str(dr.women, 200), avoid: str(dr.avoid, 200), palette: drPal } : null;
    var target = events.length ? events[0].at : (baseDate ? when(baseDate, "", "WIB") : null);

    return {
      slug: meta.slug || "", category: cat, isCouple: isCouple, title: str(meta.title),
      pair: pair, people: people, displayNames: pair.length ? pair.join(" & ") : str(meta.title),
      theme: /^[a-z0-9-]{1,40}$/.test(theme) ? theme : "",
      welcome: str(c.welcome, 1000) || str(tx.opening, 1000), quote: { text: str(tx.quote, 500) || str((c.quote || {}).text, 400), source: str(tx.quoteSource, 80) || str((c.quote || {}).source, 80) },
      cover: photoUrl(ph.cover), gallery: gallery, events: events, target: target, story: story, accounts: accounts,
      dress: dress, giftAddress: giftAddress, closing: str(tx.closing, 600) || str(c.closing, 600),
      music: { on: music.enabled !== false, src: TRACKS[music.track] || TRACKS["paulyudin-romantic-wedding-song"] },
      features: { countdown: ft.countdown !== false, rsvp: ft.rsvp !== false, wishes: ft.guestbook !== false, gift: !!ft.gift && (accounts.length > 0 || !!giftAddress), story: ft.story !== false && story.length > 0 },
      mode: meta.mode || "live"
    };
  }
  function when(date, time, tz) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return null;
    var t = /^\d{2}:\d{2}$/.test(time || "") ? time : "08:00";
    var d = new Date(date + "T" + t + ":00" + (TZ[tz] || TZ.WIB)); return isNaN(d) ? null : d;
  }

  /* ---------- tamu ---------- */
  function guestName() {
    var q = new URLSearchParams(location.search), n = q.get("to") || q.get("kpd") || q.get("u") || "";
    n = n.replace(/\+/g, " ").replace(/[<>{}\[\]\\]/g, "").replace(/\s+/g, " ").trim();
    return n.slice(0, 60);
  }

  /* ---------- sumber undangan ---------- */
  function resolve() {
    var q = new URLSearchParams(location.search);
    var demo = q.get("demo"), prev = q.get("preview");
    var seg = location.pathname.replace(/^\/+|\/+$/g, "").replace(/\.html$/, "").replace(/^(en|id)\//, ""); /* /en/<slug> (Next) */
    if (demo) return Promise.resolve(demoData(q.get("theme")));
    if (prev && /^[0-9a-f-]{36}$/i.test(prev)) return loadPreview(prev);
    var slug = q.get("slug") || (seg && !RESERVED.test(seg) && /^[a-z0-9]+(-[a-z0-9]+)*$/i.test(seg) ? seg : "");
    if (!slug) return Promise.reject(new Error("tidak_tersedia"));
    return rpc("get_public_invitation", { p_slug: slug }).then(function (r) {
      if (!r || r.error) throw new Error(r && r.error || "tidak_tersedia");
      /* paket Signature: tampilkan film 3D (membaca data yang sama dari database), bukan engine 2D */
      return (r.experience === "3d" ? to3d(r.template_id, { slug: slug }) : Promise.resolve(false)).then(function (moved) {
        if (moved) return new Promise(function () {});
        return { vm: normalize(r.content, { slug: slug, title: r.title, category: r.category, event_date: r.event_date, mode: "live" }), template: r.template_id, experience: r.experience || "2d" };
      });
    });
  }
  /* Pengalihan ke build 3D tema template (theme_key + preview_url /assets-signature/...). false = template bukan tema 3D. */
  function to3d(templateId, who) {
    if (!templateId) return Promise.resolve(false);
    return fetch(BASE + "/rest/v1/templates?slug=eq." + encodeURIComponent(templateId) + "&select=theme_key,preview_url", { headers: headers() })
      .then(function (r) { return r.json(); }).then(function (rows) {
        var t = Array.isArray(rows) && rows[0];
        if (!t || !/^[a-z0-9-]{1,40}$/.test(t.theme_key || "") || !/^\/assets-signature\//.test(t.preview_url || "")) return false;
        var q = new URLSearchParams(); if (who.slug) q.set("slug", who.slug); if (who.preview) q.set("preview", who.preview);
        q.set("theme", t.theme_key); var g = guestName(); if (g) q.set("to", g);
        location.replace("/assets-signature/invite/index?" + q.toString()); return true;
      }).catch(function () { return false; });
  }
  function loadPreview(id) {
    var tk = ownerToken();
    if (!tk) return Promise.reject(new Error("perlu_masuk"));
    return fetch(BASE + "/rest/v1/invitations?id=eq." + encodeURIComponent(id) + "&select=title,slug,category,template_id,package_type,event_date,content", { headers: headers(tk) })
      .then(function (r) { return r.json(); }).then(function (rows) {
        var r = Array.isArray(rows) && rows[0]; if (!r) throw new Error("tidak_tersedia");
        return (r.package_type === "signature" ? to3d(r.template_id, { preview: id }) : Promise.resolve(false)).then(function (moved) {
          if (moved) return new Promise(function () {});
          return { vm: normalize(r.content, { slug: r.slug, title: r.title, category: r.category, event_date: r.event_date, mode: "preview" }), template: r.template_id };
        });
      });
  }

  /* ---------- aksi tamu ---------- */
  var local = { wishes: [] };
  /* Kiriman tamu lewat Edge Function guest-submit (rate limit server-side per IP ber-hash + perangkat + undangan).
     Kode edit RSVP hanya di badan POST (bukan URL) dan disimpan di localStorage perangkat ini. */
  function deviceId() {
    try { var k = "nm:dev", v = localStorage.getItem(k); if (v && /^[A-Za-z0-9_-]{16,64}$/.test(v)) return v;
      var b = new Uint8Array(18); crypto.getRandomValues(b); v = Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); localStorage.setItem(k, v); return v;
    } catch (e) { return ""; }
  }
  function guest(body) {
    if (!BASE || !KEY) return Promise.reject(new Error("config"));
    body.dev = deviceId() || undefined;
    return fetch(BASE + "/functions/v1/guest-submit", { method: "POST", headers: headers(), body: JSON.stringify(body), credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (j && typeof j === "object" && (j.ok === true || j.error)) return j; throw new Error("http_" + r.status); }); });
  }
  function sendRsvp(vm, d) {
    if (vm.mode !== "live") return Promise.resolve({ ok: true, preview: true });
    return guest({ action: "rsvp", slug: vm.slug, name: d.name, attendance: d.attendance, pax: d.pax, note: d.note || null, code: d.code || null });
  }
  function lookupRsvp(vm, code) {
    if (vm.mode !== "live") return Promise.resolve({ ok: false, error: "kode_tidak_valid" });
    return guest({ action: "rsvp_lookup", slug: vm.slug, code: code });
  }
  function sendWish(vm, d) {
    if (vm.mode !== "live") { var x = { id: "l" + Date.now(), name: d.name, message: d.message, attendance: d.attendance || null, created_at: new Date().toISOString() }; local.wishes.unshift(x); return Promise.resolve({ ok: true, wish: x, preview: true }); }
    return guest({ action: "wish", slug: vm.slug, name: d.name, message: d.message, attendance: d.attendance || null });
  }
  function wishes(vm, before) {
    if (vm.mode !== "live") { var all = (vm.mode === "demo" ? (vm.demoWishes ? vm.demoWishes : vm.isCouple ? DEMO_WISHES : vm.category === "aqiqah" ? DEMO_WISHES_AQ : vm.category === "graduation" ? DEMO_WISHES_GR : vm.category === "corporate" || vm.category === "seminar" ? DEMO_WISHES_EV : DEMO_WISHES_KID) : []).concat([]); all = local.wishes.concat(all); return Promise.resolve({ total: all.length, items: all }); }
    return rpc("list_wishes", { p_slug: vm.slug, p_before: before || null, p_limit: 20 });
  }

  /* ---------- data demo (hanya untuk tombol "Lihat demo" di galeri template) ---------- */
  var DEMO_WISHES = [
    { id: "d1", name: "Keluarga Wiratama", message: "Selamat menempuh hidup baru. Semoga menjadi keluarga yang sakinah, mawaddah, warahmah.", attendance: "hadir", created_at: "2026-11-01T09:12:00+07:00" },
    { id: "d2", name: "Rani & Bima", message: "Ikut bahagia! Semoga langgeng sampai kakek nenek.", attendance: "hadir", created_at: "2026-10-30T19:40:00+07:00" },
    { id: "d3", name: "Teman SMA 3", message: "Maaf belum bisa datang, doa terbaik untuk kalian berdua.", attendance: "tidak", created_at: "2026-10-28T08:05:00+07:00" }
  ];
  var DEMO_WISHES_KID = [
    { id: "k1", name: "Tante Mira & Om Bayu", message: "Selamat ulang tahun, Sayang! Semoga sehat, ceria, dan makin pintar.", attendance: "hadir", created_at: "2026-11-01T09:12:00+07:00" },
    { id: "k2", name: "Kirana (teman TK)", message: "Happy birthday! Sampai ketemu di pesta ya!", attendance: "hadir", created_at: "2026-10-30T19:40:00+07:00" },
    { id: "k3", name: "Eyang Putri", message: "Doa terbaik untuk cucu tersayang. Maaf Eyang belum bisa datang.", attendance: "tidak", created_at: "2026-10-28T08:05:00+07:00" }
  ];
  var DEMO_WISHES_EV = [
    { id: "e1", name: "Tim Pixel Pioneers", message: "Gak sabar! Kami sudah siapkan ide dan kopi seember. Sampai ketemu di arena!", attendance: "hadir", created_at: "2026-11-01T09:12:00+07:00" },
    { id: "e2", name: "Dika (Mentor)", message: "Siap membimbing para peserta. Semoga banyak project keren lahir di sini.", attendance: "hadir", created_at: "2026-10-30T19:40:00+07:00" },
    { id: "e3", name: "Salsa", message: "Maaf bentrok jadwal kuliah, semoga sukses acaranya!", attendance: "tidak", created_at: "2026-10-28T08:05:00+07:00" }
  ];
  var DEMO_WISHES_AQ = [
    { id: "q1", name: "Ustadzah Halimah", message: "Barakallahu lakum. Semoga menjadi anak yang salihah, penyejuk mata, dan berbakti kepada orang tua.", attendance: "hadir", created_at: "2026-11-01T09:12:00+07:00" },
    { id: "q2", name: "Tante Mira & Om Bayu", message: "Selamat atas kelahiran si kecil! Semoga sehat selalu dan tumbuh penuh kasih sayang.", attendance: "hadir", created_at: "2026-10-30T19:40:00+07:00" },
    { id: "q3", name: "Eyang Putri", message: "Doa terbaik untuk cucu tersayang. Maaf Eyang belum bisa datang, insyaAllah segera berkunjung.", attendance: "tidak", created_at: "2026-10-28T08:05:00+07:00" }
  ];
  var DEMO_WISHES_GR = [
    { id: "w1", name: "Prof. Hendra (Dosen Pembimbing)", message: "Selamat atas kelulusannya! Semoga ilmunya bermanfaat dan sukses di langkah berikutnya.", attendance: "hadir", created_at: "2026-11-01T09:12:00+07:00" },
    { id: "w2", name: "Tante Mira & Om Bayu", message: "Bangga banget! Selamat ya, sarjana baru. Semoga cepat dapat kerja impian.", attendance: "hadir", created_at: "2026-10-30T19:40:00+07:00" },
    { id: "w3", name: "Kak Dinda (Teman Seperjuangan)", message: "Maaf belum bisa hadir, selamat wisuda! Traktirannya nanti ya.", attendance: "tidak", created_at: "2026-10-28T08:05:00+07:00" }
  ];
  /* demo per kategori acara: tema ulang tahun memakai data contoh ulang tahun */
  /* o = theme.json "demo" (opsional): { name, full, parents, age } untuk menyesuaikan data contoh */
  function demoFor(theme, cat, o) {
    if (cat === "aqiqah") return demoAqiqah(theme, o);
    if (cat === "graduation") return demoGraduation(theme, o);
    if (cat === "other") return demoOther(theme, o);
    var evt = cat === "corporate" || cat === "seminar";
    if (cat !== "birthday" && !evt) return demoData(theme);
    o = o || {}; var nm = str(o.name, 30) || "Alesha", age = str(o.age, 10) || "5";
    var u = function (seed, w, h) { return "https://picsum.photos/seed/" + seed + "/" + w + "/" + h; };
    var d = new Date(Date.now() + 47 * 864e5), iso = d.toISOString().slice(0, 10);
    var content = {
      theme: /^[a-z0-9-]{1,40}$/.test(theme || "") ? theme : "",
      names: { a: nm },
      couple: { bride: { full: str(o.full, 80) || "Alesha Putri Maharani", parents: str(o.parents, 120) || "Putri kecil Bapak Dimas Pratama & Ibu Rania Larasati" } },
      welcome: str(o.welcome, 1000) || "Hore, " + nm + " genap " + age + " tahun! Kami mengundang keluarga dan teman-teman untuk merayakan pesta ulang tahunnya bersama kami.",
      quote: { text: str(o.quote, 400) || "Setiap tahun bersamamu adalah hadiah terindah bagi kami.", source: str(o.quoteSource, 80) || "Ayah & Bunda" },
      photos: { cover: u("nm-kid-cover", 900, 1200), bride: u("nm-kid", 600, 800), gallery: ["k1", "k2", "k3", "k4", "k5", "k6"].map(function (s, i) { return u("nm-" + s, i % 3 === 0 ? 800 : 900, i % 3 === 0 ? 1100 : 700); }) },
      event: { name: str(o.eventName, 60) || "Pesta Ulang Tahun ke-" + age, start: str(o.start, 5) || "15:00", end: str(o.end, 5) || "18:00", tz: "WIB", venue: str(o.venue, 120) || "Ballroom Taman Ceria", address: str(o.address, 300) || "Jl. Melati Raya No. 21, Cikarang Utara, Bekasi", maps: "https://maps.google.com/?q=Cikarang" },
      story: Array.isArray(o.story) && o.story.length ? o.story.slice(0, 6).map(function (x, i) { x = x || {}; return { date: str(x.date, 40), title: str(x.title, 80), text: str(x.text, 600), photo: i === 0 ? u("nm-kid-s1", 700, 500) : i === 2 ? u("nm-kid-s3", 700, 500) : "" }; }) : [
        { date: "Maret 2021", title: "Hari Pertama di Dunia", text: nm + " lahir di pagi yang cerah dan langsung jadi pusat dunia kecil kami.", photo: u("nm-kid-s1", 700, 500) },
        { date: "Maret 2022", title: "Langkah Pertama", text: "Di ulang tahun pertamanya, " + nm + " berjalan sendiri menuju kue ulang tahunnya.", photo: "" },
        { date: "Juli 2025", title: "Hari Pertama Sekolah", text: "Dengan tas barunya, " + nm + " berangkat ke TK dengan senyum lebar.", photo: u("nm-kid-s3", 700, 500) }
      ],
      gift: { bank: "BCA", number: "1234567890", holder: "Rania Larasati" },
      giftAddress: "Jl. Melati Raya No. 21, Cikarang Utara, Bekasi 17530",
      closing: str(o.closing, 600) || "Terima kasih sudah menjadi bagian dari hari istimewa " + nm + ". Kami tunggu kehadiranmu di pesta!",
      music: { enabled: true, track: "paulyudin-romantic-wedding-song" },
      features: { countdown: true, rsvp: true, guestbook: true, gift: true, story: true }
    };
    return { vm: normalize(content, { slug: "demo", title: str(o.title, 80) || "Ulang Tahun " + nm, category: evt ? cat : "birthday", event_date: iso, mode: "demo" }), template: theme || "" };
  }
  function demoAqiqah(theme, o) {
    o = o || {}; var nm = str(o.name, 30) || "Aisyah";
    var u = function (seed, w, h) { return "https://picsum.photos/seed/" + seed + "/" + w + "/" + h; };
    var d = new Date(Date.now() + 47 * 864e5), iso = d.toISOString().slice(0, 10);
    var content = {
      theme: /^[a-z0-9-]{1,40}$/.test(theme || "") ? theme : "",
      names: { a: nm },
      couple: { bride: { full: str(o.full, 80) || "Aisyah Humaira Putri", parents: str(o.parents, 120) || "Putri pertama Bapak Dimas Pratama & Ibu Rania Larasati" } },
      welcome: "Assalamu'alaikum warahmatullahi wabarakatuh. Dengan memohon rahmat dan ridha Allah SWT, kami bermaksud menyelenggarakan tasyakuran aqiqah putri kami. Merupakan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir dan memberikan doa.",
      quote: { text: "Setiap anak tergadaikan dengan aqiqahnya, disembelihkan untuknya pada hari ketujuh, dicukur rambutnya, dan diberi nama.", source: "HR. Abu Dawud" },
      photos: { cover: u("nm-baby-cover", 900, 1200), bride: u("nm-baby", 600, 800), gallery: ["b1", "b2", "b3", "b4", "b5", "b6"].map(function (s, i) { return u("nm-" + s, i % 3 === 0 ? 800 : 900, i % 3 === 0 ? 1100 : 700); }) },
      event: { name: "Tasyakuran Aqiqah", start: "10:00", end: "13:00", tz: "WIB", venue: "Kediaman Bapak Dimas Pratama", address: "Jl. Melati Raya No. 21, Cikarang Utara, Bekasi", maps: "https://maps.google.com/?q=Cikarang" },
      story: [
        { date: "Juni 2026", title: "Kabar Bahagia", text: "Kami mendapat kabar bahwa keluarga kecil kami akan bertambah. Alhamdulillah.", photo: "" },
        { date: "Februari 2027", title: "Hari Kelahiran", text: nm + " lahir dengan sehat, membawa tangis haru dan syukur yang tak terhingga.", photo: u("nm-baby-s2", 700, 500) },
        { date: "Hari ke-7", title: "Nama yang Indah", text: "Kami memberinya nama " + nm + ", dengan doa semoga tumbuh menjadi anak salihah.", photo: "" }
      ],
      gift: { bank: "BSI", number: "7123456789", holder: "Rania Larasati" },
      giftAddress: "Jl. Melati Raya No. 21, Cikarang Utara, Bekasi 17530",
      closing: "Atas kehadiran dan doa restu Bapak/Ibu/Saudara/i, kami ucapkan terima kasih. Wassalamu'alaikum warahmatullahi wabarakatuh.",
      music: { enabled: true, track: "paulyudin-romantic-wedding-song" },
      features: { countdown: true, rsvp: true, guestbook: true, gift: true, story: true }
    };
    return { vm: normalize(content, { slug: "demo", title: "Aqiqah " + nm, category: "aqiqah", event_date: iso, mode: "demo" }), template: theme || "" };
  }
  function demoGraduation(theme, o) {
    o = o || {}; var nm = str(o.name, 30) || "Alesha";
    var u = function (seed, w, h) { return "https://picsum.photos/seed/" + seed + "/" + w + "/" + h; };
    var d = new Date(Date.now() + 47 * 864e5), iso = d.toISOString().slice(0, 10);
    var content = {
      theme: /^[a-z0-9-]{1,40}$/.test(theme || "") ? theme : "",
      names: { a: nm },
      couple: { bride: { full: str(o.full, 80) || "Alesha Putri Maharani, S.Pd.", parents: str(o.parents, 120) || "Putri pertama Bapak Dimas Pratama & Ibu Rania Larasati" } },
      welcome: str(o.welcome, 1000) || "Alhamdulillah, setelah perjalanan panjang penuh doa, begadang, dan revisi, " + nm + " resmi menyelesaikan studinya. Kami mengundang Bapak/Ibu/Saudara/i untuk berbagi kebahagiaan di syukuran kelulusan ini.",
      quote: { text: str(o.quote, 400) || "Sesungguhnya bersama kesulitan ada kemudahan.", source: str(o.quoteSource, 80) || "QS. Al-Insyirah: 6" },
      photos: { cover: u("nm-grad-cover", 900, 1200), bride: u("nm-grad", 600, 800), gallery: ["g1", "g2", "g3", "g4", "g5", "g6"].map(function (s, i) { return u("nm-grad-" + s, i % 3 === 0 ? 800 : 900, i % 3 === 0 ? 1100 : 700); }) },
      event: { name: str(o.eventName, 60) || "Syukuran Wisuda", start: str(o.start, 5) || "11:00", end: str(o.end, 5) || "14:00", tz: "WIB", venue: str(o.venue, 120) || "Aula Gedung Serbaguna", address: str(o.address, 300) || "Jl. Melati Raya No. 21, Cikarang Utara, Bekasi", maps: "https://maps.google.com/?q=Cikarang" },
      story: Array.isArray(o.story) && o.story.length ? o.story.slice(0, 6).map(function (x, i) { x = x || {}; return { date: str(x.date, 40), title: str(x.title, 80), text: str(x.text, 600), photo: i === 1 ? u("nm-grad-s2", 700, 500) : "" }; }) : [
        { date: "Agustus 2022", title: "Hari Pertama Kuliah", text: "Dengan almamater baru dan tekad besar, " + nm + " memulai perjalanan menuju gelar sarjana.", photo: "" },
        { date: "Juni 2026", title: "Sidang Skripsi", text: "Setelah berbulan-bulan revisi dan begadang, skripsi " + nm + " dinyatakan lulus dengan nilai memuaskan.", photo: u("nm-grad-s2", 700, 500) },
        { date: "Januari 2027", title: "Hari Wisuda", text: "Toga dikenakan, topi dilempar ke udara. Satu bab selesai, bab berikutnya segera dimulai.", photo: "" }
      ],
      gift: { bank: str(o.bank, 40) || "BCA", number: "1234567890", holder: str(o.holder, 80) || "Rania Larasati" },
      giftAddress: str(o.giftAddress, 300) || "Jl. Melati Raya No. 21, Cikarang Utara, Bekasi 17530",
      closing: str(o.closing, 600) || "Terima kasih atas doa, dukungan, dan kehadiran Anda di hari kelulusan ini. Semoga kebahagiaan ini juga menjadi milik kita semua.",
      music: { enabled: true, track: "paulyudin-romantic-wedding-song" },
      features: { countdown: true, rsvp: true, guestbook: true, gift: true, story: true }
    };
    var r = { vm: normalize(content, { slug: "demo", title: str(o.title, 80) || "Wisuda " + nm, category: "graduation", event_date: iso, mode: "demo" }), template: theme || "" };
    if (Array.isArray(o.wishes)) r.vm.demoWishes = o.wishes.slice(0, 6).map(function (x, i) { x = x || {}; return { id: "g" + i, name: str(x.name, 60), message: str(x.message, 300), attendance: x.attendance || null, created_at: new Date(Date.now() - (i + 1) * 864e5 * 4).toISOString() }; });
    return r;
  }
  /* kategori "other" (acara lain, mis. manasik haji TK): seluruh isi demo dibaca dari theme.json "demo" */
  function demoOther(theme, o) {
    o = o || {}; var nm = str(o.name, 40) || "Acara Kita";
    var u = function (seed, w, h) { return "https://picsum.photos/seed/" + seed + "/" + w + "/" + h; };
    var d = new Date(Date.now() + 47 * 864e5), iso = d.toISOString().slice(0, 10);
    if (/^\d\d-\d\d$/.test(o.annual || "")) { var yy = new Date().getUTCFullYear(), mo = +o.annual.slice(0, 2), dd = +o.annual.slice(3); if (Date.UTC(yy, mo - 1, dd) < Date.now()) yy++; iso = yy + "-" + o.annual; }
    var content = {
      theme: /^[a-z0-9-]{1,40}$/.test(theme || "") ? theme : "",
      names: { a: nm },
      couple: { bride: { full: str(o.full, 80) || nm, parents: str(o.parents, 120) } },
      welcome: str(o.welcome, 1000) || "Dengan hormat, kami mengundang Bapak/Ibu/Saudara/i untuk hadir dan berbagi kebahagiaan di acara kami.",
      quote: { text: str(o.quote, 400), source: str(o.quoteSource, 80) },
      photos: { cover: u("nm-oth-cover", 900, 1200), bride: u("nm-oth", 600, 800), gallery: ["g1", "g2", "g3", "g4", "g5", "g6"].map(function (s, i) { return u("nm-oth-" + s, i % 3 === 0 ? 800 : 900, i % 3 === 0 ? 1100 : 700); }) },
      event: { name: str(o.eventName, 60) || "Acara", start: str(o.start, 5) || "09:00", end: str(o.end, 5) || "12:00", tz: "WIB", venue: str(o.venue, 120) || "Aula Serbaguna", address: str(o.address, 300) || "Jl. Melati Raya No. 21, Cikarang Utara, Bekasi", maps: str(o.maps, 300) || "https://maps.google.com/?q=Cikarang" },
      story: Array.isArray(o.story) ? o.story.slice(0, 6).map(function (x, i) { x = x || {}; return { date: str(x.date, 40), title: str(x.title, 80), text: str(x.text, 600), photo: i === 1 ? u("nm-oth-s2", 700, 500) : "" }; }) : [],
      gift: { bank: str(o.bank, 40) || "BSI", number: "7123456789", holder: str(o.holder, 80) || "Panitia Acara" },
      giftAddress: str(o.giftAddress, 300) || "Jl. Melati Raya No. 21, Cikarang Utara, Bekasi 17530",
      closing: str(o.closing, 600) || "Terima kasih atas kehadiran dan doa Bapak/Ibu/Saudara/i.",
      music: { enabled: true, track: "paulyudin-romantic-wedding-song" },
      features: { countdown: true, rsvp: true, guestbook: true, gift: true, story: true }
    };
    var r = { vm: normalize(content, { slug: "demo", title: str(o.title, 80) || nm, category: "other", event_date: iso, mode: "demo" }), template: theme || "" };
    if (Array.isArray(o.wishes)) r.vm.demoWishes = o.wishes.slice(0, 6).map(function (x, i) { x = x || {}; return { id: "o" + i, name: str(x.name, 60), message: str(x.message, 300), attendance: x.attendance || null, created_at: new Date(Date.now() - (i + 1) * 864e5 * 4).toISOString() }; });
    return r;
  }
  function demoData(theme) {
    var u = function (seed, w, h) { return "https://picsum.photos/seed/" + seed + "/" + w + "/" + h; };
    var d = new Date(Date.now() + 47 * 864e5), iso = d.toISOString().slice(0, 10);
    var content = {
      theme: /^[a-z0-9-]{1,40}$/.test(theme || "") ? theme : "",
      names: { a: "Sekar", b: "Raka" },
      couple: { order: "pria", groom: { full: "Raka Aditya Pratama, S.T.", parents: "Putra pertama Bapak Hendra Pratama & Ibu Sri Wahyuni", ig: "raka.aditya" }, bride: { full: "Sekar Ayu Larasati, S.Ds.", parents: "Putri kedua Bapak Bambang Larasno & Ibu Dewi Kartika", ig: "sekarayu" } },
      welcome: "Dengan memohon rahmat dan ridho Tuhan Yang Maha Esa, kami bermaksud menyelenggarakan pernikahan putra-putri kami.",
      quote: { text: "Dan di antara tanda-tanda kekuasaan-Nya ialah Dia menciptakan untukmu pasangan dari jenismu sendiri, supaya kamu merasa tenteram kepadanya.", source: "QS. Ar-Rum: 21" },
      photos: { cover: u("nm-cover", 900, 1200), groom: u("nm-groom", 600, 800), bride: u("nm-bride", 600, 800), gallery: ["g1", "g2", "g3", "g4", "g5", "g6"].map(function (s, i) { return u("nm-" + s, i % 3 === 0 ? 800 : 900, i % 3 === 0 ? 1100 : 700); }) },
      event: { name: "Akad Nikah", start: "08:00", end: "10:00", tz: "WIB", venue: "Masjid Al-Ikhlas", address: "Jl. Kenanga No. 12, Cikarang Utara, Bekasi", maps: "https://maps.google.com/?q=Cikarang" },
      events: [
        { name: "Resepsi", date: iso, start: "11:00", end: "14:00", tz: "WIB", venue: "Gedung Serbaguna Kenanga", address: "Jl. Kenanga No. 20, Cikarang Utara, Bekasi", maps: "https://maps.google.com/?q=Cikarang" }
      ],
      story: [
        { date: "Agustus 2019", title: "Pertama Bertemu", text: "Kami berkenalan di sebuah pameran desain kampus. Obrolan singkat soal kopi berubah jadi janji bertemu lagi.", photo: u("nm-s1", 700, 500) },
        { date: "Februari 2022", title: "Menjalin Kasih", text: "Setelah bertahun-tahun bersahabat, kami memutuskan untuk melangkah bersama.", photo: "" },
        { date: "Juni 2026", title: "Lamaran", text: "Di hadapan kedua keluarga, kami bersepakat menuju hari yang paling kami nantikan.", photo: u("nm-s3", 700, 500) }
      ],
      gift: { bank: "BCA", number: "1234567890", holder: "Raka Aditya Pratama" },
      accounts: [{ bank: "GoPay", number: "081234567890", holder: "Sekar Ayu Larasati" }],
      giftAddress: "Jl. Melati No. 8, Cikarang Utara, Bekasi 17530",
      closing: "Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir dan memberikan doa restu.",
      music: { enabled: true, track: "paulyudin-romantic-wedding-song" },
      features: { countdown: true, rsvp: true, guestbook: true, gift: true, story: true }
    };
    return { vm: normalize(content, { slug: "demo", title: "Raka & Sekar", category: "wedding", event_date: iso, mode: "demo" }), template: "nusa-essential" };
  }

  w.NMInvite = w.NMInvite || {};
  w.NMInvite.data = { resolve: resolve, demo: demoFor, normalize: normalize, guestName: guestName, sendRsvp: sendRsvp, lookupRsvp: lookupRsvp, sendWish: sendWish, wishes: wishes };
})(window);
