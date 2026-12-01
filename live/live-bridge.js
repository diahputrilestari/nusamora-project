/* NusaMora Live Guest: jembatan ke database (backend/admin-live.sql). Aktif HANYA bila alamat memuat ?t=<token tamu 32 heksadesimal>.
   Tanpa token, halaman berjalan sebagai demo seperti semula (tidak ada panggilan jaringan). Semua hook dibungkus try/catch agar tidak merusak halaman. */
(function () {
  "use strict";
  var q = null, DEMO = ""; try { var sp = new URLSearchParams(location.search); q = sp.get("t"); DEMO = sp.get("venue") || ""; } catch (e) { return; }
  /* mode demo venue: ?venue=<kunci> (tanpa token tamu) hanya menampilkan tema, dekor, dan menu venue aktif. Tidak masuk ruangan, tidak ada chat/sinkronisasi. */
  if (!q || !/^[0-9a-f]{32}$/.test(q)) { if (!/^[a-z0-9][a-z0-9-]{1,38}$/.test(DEMO)) return; q = ""; } else DEMO = "";
  var TOKEN = q, C = window.NM_CONFIG || {}, d = document, $ = function (s) { return d.querySelector(s); };
  if (!C.SUPABASE_URL || !C.SUPABASE_ANON_KEY || !window.fetch) return;
  var CONTENT = null;
  /* tirai pemuatan (lihat skrip kecil di <head>): halaman baru tampil setelah tema, lukisan, dekor, dan avatar venue selesai diunduh */
  var themeDone = false, jobs = 0, root = d.documentElement;
  function veilOn() { try { root.classList.add("nmv"); } catch (e) { } }
  function veilOff() { var rm = function () { try { root.classList.remove("nmv"); } catch (e) { } }; try { if (typeof P !== "undefined" && P && window.requestAnimationFrame) requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(rm, 150); }); }); else rm(); } catch (e) { rm(); } }
  function settle() {
    if (!themeDone || jobs > 0) return;
    if (typeof P !== "undefined" && P && (decorPending || tintPending)) return;
    veilOff();
  }
  function job(p) { if (!p || typeof p.then !== "function") return; jobs++; var f = function () { jobs--; settle(); }; p.then(f, f); }
  setTimeout(veilOff, 9000);
  var THEME = null, CFG = null, joined = false, hb = null, poll = null, sy = null, raf = 0, peers = {}, lastT = 0, syncBusy = false, syncAt = 0, sentName = "", seen = {}, mine = {}, esc2 = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var MSG = { token_tidak_valid: "Link tamu tidak berlaku.", dimatikan: "Live Guest sedang dimatikan oleh penyelenggara.", ruangan_ditutup: "Ruangan sedang ditutup oleh penyelenggara.", penuh: "Ruangan sedang penuh. Coba lagi beberapa saat lagi.", diblokir: "Akses Anda ke ruangan ini diblokir oleh penyelenggara.",
    chat_nonaktif: "Chat sedang dimatikan.", dibisukan: "Anda sedang dibisukan sementara.", terlalu_cepat: "Tunggu sebentar sebelum mengirim lagi.", belum_masuk: "Anda belum masuk ke ruangan.", pesan_tidak_valid: "Pesan tidak valid (1 sampai 300 karakter).", interaksi_tidak_aktif: "Interaksi ini sedang tidak tersedia." };

  function rpc(name, args) {
    return fetch(C.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/" + name, { method: "POST", headers: { "Content-Type": "application/json", apikey: C.SUPABASE_ANON_KEY, Authorization: "Bearer " + C.SUPABASE_ANON_KEY }, body: JSON.stringify(args || {}) })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error("http_" + r.status)); });
  }
  function toast(t, bad) {
    var e = $("#nmb-toast"); if (!e) { e = d.createElement("div"); e.id = "nmb-toast"; e.setAttribute("role", "status"); e.style.cssText = "position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:9998;max-width:min(90vw,420px);padding:10px 16px;border-radius:14px;font:600 13px Inter,system-ui,sans-serif;color:#fff;text-align:center;pointer-events:none"; d.body.appendChild(e); }
    e.style.background = bad ? "rgba(160,40,40,.95)" : "rgba(40,40,70,.92)"; e.textContent = t; e.style.display = "block"; clearTimeout(toast.t); toast.t = setTimeout(function () { e.style.display = "none"; }, 3500);
  }
  function block(t) {
    var o = $("#nmb-block"); if (!o) { o = d.createElement("div"); o.id = "nmb-block"; o.setAttribute("role", "alertdialog"); o.setAttribute("aria-modal", "true"); o.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(20,16,40,.88);color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;font:16px Inter,system-ui,sans-serif"; d.body.appendChild(o); }
    o.innerHTML = "<div><p style=\"margin:0 0 16px\">" + esc2(t) + "</p><button type=\"button\" onclick=\"location.reload()\" style=\"padding:10px 18px;border-radius:12px;border:0;font-weight:600;cursor:pointer\">Muat ulang</button></div>";
  }
  function safe(fn) { return function () { try { return fn.apply(this, arguments); } catch (e) { return undefined; } }; }

  /* ---- konfigurasi dari admin: area (nama, ikon, aktif/nonaktif) dan fitur. Koordinat TIDAK dipakai: letak objek pada pemandangan ditetapkan oleh halaman. ---- */
  function applyConfig(c) {
    CFG = c;
    try { window.tw = function () { }; } catch (e) { }
    var v = c.venue;
    if (v && typeof AREAS !== "undefined") {
      var by = {}; (v.areas || []).forEach(function (a) { by[a.id] = a; });
      var known = {}; AREAS.forEach(function (a) { known[a.id] = 1; });
      for (var i = AREAS.length - 1; i >= 0; i--) {
        var a = AREAS[i], s = by[a.id];
        if (!s) { if ((v.areas || []).length) AREAS.splice(i, 1); continue; }
        if (s.name) a.n = s.name; if (s.icon) a.t = s.icon; if (typeof s.label === "string" && s.label.trim()) a.lb = s.label.trim().slice(0, 16);
      }
    }
    var f = c.features || {};
    if (typeof AREAS !== "undefined") {
      if (f.gallery === false) removeArea("galeri"); if (f.guestbook === false) removeArea("buku");
    }
  }
  /* menu area (#ml) dibangun halaman dari daftar tetap; sembunyikan tombol area yang dimatikan admin */
  var hideMenu = safe(function () {
    if (typeof AREAS === "undefined") return; var LB = { stage: "Panggung", resepsi: "Resepsi", booth: "Booth", galeri: "Galeri", video: "Video", buku: "Buku Tamu", kuliner: "Kuliner", istirahat: "Istirahat" };
    var keep = {}; AREAS.forEach(function (a) { keep[a.id] = 1; });
    d.querySelectorAll("#ml button").forEach(function (b) { var t = (b.textContent || "").trim(); Object.keys(LB).forEach(function (id) { if (LB[id] === t && !keep[id]) b.style.setProperty("display", "none", "important"); }); });
  });
  /* label pendek tombol menu: venue boleh mengisi "label" per area (mis. acara hackathon: Guest Book, Networking). Tanpa label = teks bawaan halaman. */
  var relabelMenu = safe(function () {
    if (typeof AREAS === "undefined") return;
    AREAS.forEach(function (a) { if (!a.lb) return; var b = d.querySelector('#ml .nv[data-id="' + a.id + '"]'), x = b && b.querySelector(".tx"); if (x) x.textContent = a.lb; });
  });
  function removeArea(id) { for (var i = AREAS.length - 1; i >= 0; i--) if (AREAS[i].id === id) AREAS.splice(i, 1); }

  /* ---- isi undangan pelanggan (nama, acara, foto, hadiah, RSVP, ucapan, fitur) ---- */
  /* musik latar dimatikan pelanggan: tombol disembunyikan dan audio dibisukan */
  function muteMusic() {
    var st = document.createElement("style"); st.textContent = "#nmmute{display:none!important}"; document.head.appendChild(st);
    try { if (typeof NMMUS !== "undefined" && NMMUS.audio) { NMMUS.audio.muted = true; NMMUS.audio.pause(); NMMUS.audio.autoplay = false; NMMUS.audio.addEventListener("play", function () { try { NMMUS.audio.pause(); } catch (e) { } }); } } catch (e) { }
  }
  function applyContent(c) {
    if (!c || typeof c !== "object") return; CONTENT = c;
    try { if (window.NMLC) window.NMLC.apply(c, { token: TOKEN, rpc: rpc }); } catch (e) { }
    try { rpc("guest_open", { p_token: TOKEN }).then(function () { }, function () { }); } catch (e) { }
    if (joined && window.NMLC) setTimeout(function () { window.NMLC.greet(); }, 800);
    var f = c.features || {};
    avPolicy();
    try { if (c.music && c.music.enabled === false) muteMusic(); } catch (e) { }
    try {
      if (typeof AREAS !== "undefined") {
        if (f.photobooth === false) removeArea("booth"); if (f.gallery === false) removeArea("galeri"); if (f.guestbook === false) removeArea("buku"); if (f.video !== true || !(c.live && c.live.videoUrl)) removeArea("video");
      }
      hideMenu(); relabelMenu();
      if (f.livechat === false) { var ch = $("#chat"); if (ch) ch.style.display = "none"; }
    } catch (e) { }
  }
  var loadContent = safe(function () { rpc("live_invitation", { p_token: TOKEN }).then(applyContent, function () { }); });

  /* ---- masuk ruangan ---- */
  function join() {
    rpc("live_join", { p_token: TOKEN }).then(function (r) {
      if (!r || !r.ok) { block(MSG[r && r.reason] || "Tidak bisa masuk ke ruangan."); return; }
      joined = true; setOnline(r.online); stripDemo(); hideMenu(); relabelMenu(); buildBars(); if (!(CONTENT && CONTENT.features && CONTENT.features.games === false)) buildGames(); if (window.NMLC && CONTENT) setTimeout(function () { window.NMLC.greet(); }, 1800);
      hb = setInterval(function () { rpc("live_heartbeat", { p_token: TOKEN }).then(function (n) { if (n === -1) { clearInterval(hb); clearInterval(poll); stopSync(); block("Anda keluar dari ruangan (ditutup atau diblokir oleh penyelenggara)."); } else if (typeof n === "number") setOnline(n); }, function () { }); }, 30000);
      poll = setInterval(pollChat, 3000); pollChat();
      sy = setInterval(syncTick, 1500); syncTick(); raf = requestAnimationFrame(stepPeers);
    }, function () { toast("Tidak dapat terhubung ke server. Mode demo tetap berjalan.", true); });
  }
  function setOnline(n) { var e = $("#cnt"); if (e && typeof n === "number") e.textContent = n; }


  /* Tema venue dari database -> mesin tema halaman (NM). Template tetap satu; tema = data (palet, jenis acara, lukisan venue). */
  var applyTheme = safe(function (t) {
    if (!t || !t.theme || typeof NM === "undefined") return;
    var id = String(t.id || "").replace(/[^\w-]/g, "").slice(0, 40); if (!id) return;
    var pt = t.painting ? String(t.painting) : null; if (pt && pt.charAt(0) === "/") pt = location.origin + pt; if (pt && !/^https:\/\//.test(pt)) pt = null;
    /* Lukisan dipakai juga sebagai panorama 3D (canvas -> WebGL). Gambar lintas-origin menodai canvas dan scene jadi hitam, jadi lukisan diunduh dulu
       (butuh header CORS) dan dipasang sebagai blob same-origin. Gagal unduh = lukisan bawaan tetap dipakai. */
    NM.registerEnv(id, { name: t.name || id, painting: null, pos: t.pos || "center 38%" });
    var ev = t.event && NM.events[t.event] ? t.event : null;
    var cfg = Object.assign({}, t.theme, { env: id }); if (ev) cfg.events = [ev];
    if (!NM.registerTheme(id, cfg)) return;
    decorPending = t.decor && typeof t.decor === "object" ? t.decor : null; tintPending = t.theme && t.theme.mono ? t.theme : null; job(applyAvatars(decorPending));
    /* unduh semua gambar dekor sekarang (disimpan di cache) agar saat tamu masuk scene langsung terpasang */
    if (decorPending) job(Promise.all(Object.keys(decorPending).filter(function (k) { return DECOR[k] && decorPending[k] && typeof decorPending[k].url === "string"; }).map(function (k) { return loadDecor(decorPending[k].url).then(function () { }, function () { }); })));
    tryDecor();
    var d = { theme: id }; if (ev) d.eventType = ev; if (t.host) d.hostName = String(t.host);
    INVDATA = Object.assign({}, (typeof INVDATA !== "undefined" && INVDATA) || {}, d);
    if (typeof applyIdentity === "function") applyIdentity();
    if (pt) job(fetch(pt, { mode: "cors", credentials: "omit" }).then(function (r) { return r.ok ? r.blob() : Promise.reject(new Error("http")); }).then(function (bl) {
      if (!/^image\/(png|jpeg|webp)$/.test(bl.type) || bl.size > 12582912) return;
      return new Promise(function (ok) { var u = URL.createObjectURL(bl), im = new Image(); im.onload = im.onerror = function () { document.documentElement.style.setProperty("--bgurl", 'url("' + u + '")'); ok(); }; im.src = u; });
    }, function () { }));
  });


  /* Dekor tema: gambar transparan per slot menggantikan dekor bawaan scene. Posisi slot ditentukan di sini (template), admin hanya memilih gambar. */
  var DECOR = {
    arch: [8.5, [[0, -37.4]]], fountain: [5.4, [[8.4, -15.5]]], speakers: [3.2, [[-9, -24.5], [9, -24.5]]], banner: [2.2, [[-10.5, -16], [10.5, -16]]],
    balloons: [2.4, [[-5.8, -21.5], [5.8, -21.5]]], gifts: [2.2, [[-3.4, -22], [3.6, -22]]],
    photobooth: [4.2, [[-12.2, -8.3]]], easel: [2.1, [[-17.5, 1.5]]], lamp: [1.2, [[-4.6, -7], [4.6, -7], [-4.6, 5], [4.6, 5]]],
    rope: [3.4, [[-16.4, -6], [16.4, -6], [-13.2, 0.5], [13.2, 0.5]]], sign: [1.4, [[-5.6, 9]]], planter: [1.2, [[5.6, 9.6], [-9, 10.5]]],
    stall_drinks: [3.6, [[-9.4, -11.5]]], stall_snacks: [3.8, [[7.4, -11.5]]], stall_candy: [3.1, [[-5.6, -10.6]]], claw: [2.8, [[12.2, -8.3]]],
    bush: [3, [[-16.5, 9], [16.5, 9]]], table: [3.9, [[-9.2, -3], [9.2, -3], [11.5, 4.2]]]
  }, DECOR_HIDE = { pelaminan: ["arch"], meja: ["table"], kuliner: ["stall_drinks", "stall_snacks", "stall_candy", "claw"],
    deco: ["arch", "fountain", "speakers", "banner", "balloons", "gifts", "photobooth", "easel", "lamp", "rope", "sign", "planter", "bush"],
    furn: ["arch", "fountain", "speakers", "banner", "balloons", "gifts", "photobooth", "easel", "lamp", "rope", "sign", "planter", "bush"] }, decorPending = null;
  /* Rasio lebar/tinggi umum tiap slot (median aset tema). Ukuran aset = muat dalam kotak (lebar nominal x tinggi nominal) dengan rasio asli:
     gambar tinggi tidak lagi jadi raksasa dan yang lebar tidak melebihi lebar slot, sehingga skala antar tema seragam. */
  var DECOR_AR = { arch: 1, balloons: .86, banner: 1, bush: 1.28, claw: 1.08, easel: .97, fountain: 1.08, gifts: .99, lamp: .76, photobooth: 1.08, planter: .97, rope: 1.02, sign: .7, speakers: .99, stall_candy: 1.12, stall_drinks: 1.24, stall_snacks: 1, table: 1.44 };
  var DCACHE = {};
  function loadDecor(url) {
    if (DCACHE[url]) return DCACHE[url];
    return (DCACHE[url] = fetch(url, { mode: "cors", credentials: "omit" }).then(function (r) { return r.ok ? r.blob() : Promise.reject(new Error("http")); }).then(function (bl) {
      if (!/^image\/(png|webp)$/.test(bl.type) || bl.size > 4194304) return Promise.reject(new Error("tipe"));
      return new Promise(function (ok, no) {
        var u = URL.createObjectURL(bl), im = new Image(); im.onload = function () {
          var k = Math.min(1, 1024 / Math.max(im.width, im.height)), c = d.createElement("canvas"); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
          c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c);
        }; im.onerror = function () { URL.revokeObjectURL(u); no(new Error("gambar")); }; im.src = u;
      });
    }).then(function (c) { return c; }, function (e) { delete DCACHE[url]; return Promise.reject(e); }));
  }
  /* lantai & karpet venue ikut palet tema: lantai = ui.soft (dikali tekstur marmer), karpet = mono.accent */
  var tintPending = null, tintScene = function (th) {
    var fl = null, cp = null;
    sc.children.forEach(function (o) { var g = o.geometry; if (!g || !o.material) return; if (g.type === "CircleGeometry" && o.material.map) fl = o; else if (g.type === "PlaneGeometry" && g.parameters && g.parameters.width === 3.4 && g.parameters.height === 44) cp = o; });
    var ok = function (c) { return typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c); };
    if (fl && th.ui && ok(th.ui.soft)) fl.material.color.set(th.ui.soft);
    if (cp && th.mono && ok(th.mono.accent)) cp.material.color.set(th.mono.accent);
  };
  /* avatar tamu bertema: slot decor av_l1..5 (laki-laki) & av_p1..5 (perempuan) menggantikan pilihan avatar bawaan; nama pilihan dari dc[slot].name */
  /* indeks di luar jumlah avatar tema (bot bawaan memakai i%4) dipetakan melingkar, bukan undefined */
  var wrapAv = function (arr) { return new Proxy(arr, { get: function (t, p) { if (typeof p === "string" && /^\d+$/.test(p) && t.length && !(p in t)) return t[+p % t.length]; return Reflect.get(t, p); } }); };
  /* kebijakan avatar dari pengaturan pelanggan: live.avatars (jenis tamu), live.allowSelect, live.avatarLimit */
  var avPolicy = safe(function () {
    var lv = CONTENT && CONTENT.live; if (!lv || typeof AV === "undefined" || typeof S === "undefined") return;
    var lim = lv.allowSelect === false ? 1 : (Number(lv.avatarLimit) > 0 ? Number(lv.avatarLimit) : 0);
    ["L", "P"].forEach(function (g) {
      if (lim && AV[g] && AV[g].length > lim) { AV[g] = wrapAv(Array.prototype.slice.call(AV[g], 0, lim)); if (typeof NA !== "undefined" && NA[g]) NA[g] = NA[g].slice(0, lim); }
    });
    if (Array.isArray(lv.avatars) && lv.avatars.length) {
      var m = lv.avatars.indexOf("tamu-pria") > -1, w = lv.avatars.indexOf("tamu-wanita") > -1;
      if (m !== w) { var keep = m ? "L" : "P", gone = m ? "gP" : "gL"; var b = document.getElementById(gone); if (b) b.style.display = "none"; if (S.g !== keep) { S.g = keep; S.i = 0; } }
    }
    try { if (typeof rAv === "function") rAv(); } catch (e) { }
  });
  var applyAvatars = safe(function (dc) {
    var ks = Object.keys(dc || {}).filter(function (k) { return /^av_([lp][1-5]|host)$/.test(k) && dc[k] && typeof dc[k].url === "string"; }).sort();
    if (!ks.length || typeof AV === "undefined" || typeof S === "undefined") return;
    return Promise.all(ks.map(function (k) { return loadDecor(dc[k].url).then(function (cv) { return { k: k, cv: cv }; }, function () { return null; }); })).then(function (res) {
      var ok = res.filter(Boolean); if (!ok.length) return;
      if (!window.__nmAvWrap) {
        window.__nmAvWrap = 1;
        var c1 = chibiC, m1 = mk;
        chibiC = function (a) {
          if (!a || !a.tv) return c1(a); var k = "i" + a.id; if (TC[k]) return TC[k];
          var c = cvs(320, Math.round(320 / a.ar), function () { }), im = new Image(); im.onload = function () { c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); if (c.t) c.t.needsUpdate = true; }; im.src = a.img; return (TC[k] = c);
        };
        mk = function (a) {
          if (!a || !a.tv) return m1(a);
          var g = new THREE.Group(), w = 2.1, h = w / a.ar; if (h > 2.7) { h = 2.7; w = h * a.ar; }
          g.add(spr(chibiC(a), w, h, 0, 0, 0)); g.userData.legs = []; return g;
        };
      }
      var grp = { L: [], P: [] }, nm = { L: [], P: [] }, host = null;
      ok.forEach(function (r) {
        if (r.k === "av_host") { var hw = Math.min(512, r.cv.width), hc = document.createElement("canvas"); hc.width = hw; hc.height = Math.max(1, Math.round(hw * r.cv.height / r.cv.width)); hc.getContext("2d").drawImage(r.cv, 0, 0, hc.width, hc.height); host = { img: hc.toDataURL("image/webp", 0.9), id: "tvav_host", ar: r.cv.width / r.cv.height, tv: 1 }; return; }
        var g = r.k.charAt(3) === "l" ? "L" : "P", c = document.createElement("canvas"), w = Math.min(320, r.cv.width); c.width = w; c.height = Math.max(1, Math.round(w * r.cv.height / r.cv.width));
        c.getContext("2d").drawImage(r.cv, 0, 0, c.width, c.height);
        grp[g].push({ img: c.toDataURL("image/webp", 0.9), id: "tv" + r.k, ar: r.cv.width / r.cv.height, tv: 1 });
        nm[g].push(String(dc[r.k].name || "Karakter " + grp[g].length).slice(0, 24));
      });
      ["L", "P"].forEach(function (g) { if (grp[g].length) { AV[g] = wrapAv(grp[g]); if (typeof NA !== "undefined") NA[g] = nm[g]; grp[g].forEach(function (a) { try { chibiC(a); } catch (e) { } }); } });
      if (host) {
        var setHost = function () {
          try {
            if (typeof coupleEnts !== "function") return; var ce = coupleEnts(), e = ce.filter(function (x) { return x.g.visible; })[0]; if (!e) return;
            /* acara pasangan (pernikahan/pertunangan): av_host = foto berdua, tampil di tengah panggung; mempelai pria disembunyikan */
            var cp = typeof nmEv === "function" && nmEv().kind === "couple";
            if (!e.g.userData.nmHost) { e.g.children.slice().forEach(function (c) { e.g.remove(c); }); var h = 2.6; e.g.add(spr(chibiC(host), h * host.ar, h, 0, 0, 0)); e.g.userData.nmHost = 1; }
            if (cp) {
              e.g.position.x = 0; if (ce[1]) { ce[1].g.visible = false; if (ce[1].el) ce[1].el.classList.add("nm-hid"); }
              if (e.el) { e.el.dataset.k = "solo"; try { if (NMID.pair) coupleLabel(e, NMID.pair); } catch (x) { } }
            }
          } catch (x) { }
        };
        if (!window.__nmHostWrap && typeof nmStage === "function") { window.__nmHostWrap = 1; var ns = nmStage; nmStage = function () { ns.apply(this, arguments); setHost(); }; }
        setHost(); var hi = setInterval(setHost, 700); setTimeout(function () { clearInterval(hi); }, 20000);
      }
      if (typeof P === "undefined" || !P) { if (!AV[S.g] || !AV[S.g][S.i]) S.i = 0; try { rAv(); } catch (e) { } }
      avPolicy();
    });
  });
  var tryDecor = safe(function () {
    if (tintPending && typeof P !== "undefined" && P && typeof THREE !== "undefined" && typeof sc !== "undefined" && sc.getObjectByName("meja")) { var tp = tintPending; tintPending = null; try { tintScene(tp); } catch (e) { } }
    if (!decorPending) settle();
    var dc = decorPending; if (!dc || typeof P === "undefined" || !P || typeof THREE === "undefined" || typeof sc === "undefined" || !sc.getObjectByName("meja")) return;
    decorPending = null;
    var slots = Object.keys(dc).filter(function (k) { return DECOR[k] && dc[k] && typeof dc[k].url === "string"; });
    Promise.all(slots.map(function (k) { return loadDecor(dc[k].url).then(function (cv) { return { k: k, cv: cv }; }, function () { return null; }); })).then(function (res) {
      var ok = res.filter(Boolean); if (!ok.length) return;
      var have = {}, grp = new THREE.Group(); grp.name = "nm-decor"; ok.forEach(function (r) { have[r.k] = 1; });
      ok.forEach(function (r) {
        var L = DECOR[r.k], ar = r.cv.width / r.cv.height, w0 = Number(dc[r.k].w) > 0 ? Number(dc[r.k].w) : L[0], w = Math.min(w0, (w0 / (DECOR_AR[r.k] || 1)) * ar), h = w / ar, tex = new THREE.CanvasTexture(r.cv);
        var pos = typeof dc[r.k].x === "number" && typeof dc[r.k].z === "number" ? (dc[r.k].mirror ? [[dc[r.k].x, dc[r.k].z], [-dc[r.k].x, dc[r.k].z]] : [[dc[r.k].x, dc[r.k].z]]) : L[1]; pos.forEach(function (p) { var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.04 })); sp.center.set(0.5, 0); sp.scale.set(w, h, 1); sp.position.set(p[0], 0, p[1]); sp.name = "nm-decor-" + r.k; grp.add(sp); });
      });
      Object.keys(DECOR_HIDE).forEach(function (g) { if (DECOR_HIDE[g].some(function (k) { return have[k]; })) { var o = sc.getObjectByName(g); if (o) o.visible = false; } });
      /* titik area (menu & teleport) dipindah ke depan kios dekor-nya */
      var AT = { booth: [-12.2, -5.4, "photobooth"], galeri: [12.2, -5.4, "claw"], kuliner: [-7.5, -8.4, "stall_drinks"], buku: [-5.6, 11.9, "sign"], istirahat: [11.5, 7.1, "table"] };
      /* posisi aset (kustom atau bawaan): titik area = 2.9 satuan di depan aset (z+), hanya jika aset itu terpasang. Aset kembar (mirror/beberapa titik) memakai yang pertama. */
      Object.keys(AT).forEach(function (id) {
        var sl = AT[id][2], o = dc[sl]; if (!have[sl]) return;
        if (o && typeof o.x === "number" && typeof o.z === "number") { AT[id][0] = o.x; AT[id][1] = o.z + 2.9; }
        else if (DECOR[sl] && DECOR[sl][1].length) { var q = DECOR[sl][1][DECOR[sl][1].length > 2 ? DECOR[sl][1].length - 1 : 0]; AT[id][0] = q[0]; AT[id][1] = q[1] + 2.9; }
        /* tetap di area jalan pemandangan (z -9.3 .. batas bawah layar) */
        AT[id][1] = Math.max(-9.3, Math.min(typeof ZMAX !== "undefined" ? ZMAX : 12, AT[id][1]));
      });
      try { if (typeof AREAS !== "undefined") AREAS.forEach(function (ar) { var t = AT[ar.id]; if (t && have[t[2]]) { ar.x = t[0]; ar.z = t[1]; } }); } catch (e) { }
      sc.add(grp);
    }).then(settle, settle);
  });

  /* Tamu lain di scene: kirim posisi sendiri, terima tamu aktif lain, tampilkan sebagai karakter. */
  function stopSync() { clearInterval(sy); try { cancelAnimationFrame(raf); } catch (e) { } Object.keys(peers).forEach(dropPeer); }
  function dropPeer(id) {
    var e = peers[id]; if (!e) return; delete peers[id];
    try { if (e.el) e.el.remove(); } catch (x) { }
    try { if (typeof sc !== "undefined" && e.g) sc.remove(e.g); } catch (x) { }
    try { var k = ents.indexOf(e); if (k >= 0) ents.splice(k, 1); } catch (x) { }
  }
  var syncTick = safe(function () {
    if (syncBusy && Date.now() - syncAt > 8000) syncBusy = false; /* permintaan menggantung: jangan hentikan sinkron selamanya */
    if (syncBusy || typeof P === "undefined" || !P || !P.g || typeof ent !== "function") return;
    syncBusy = true; syncAt = Date.now();
    var pos = P.g.position, args = { p_token: TOKEN, p_x: Math.round(pos.x * 100) / 100, p_z: Math.round(pos.z * 100) / 100, p_av: { g: S.g, i: S.i } };
    if (!isFinite(args.p_x) || !isFinite(args.p_z)) { args.p_x = null; args.p_z = null; }
    /* nama yang diketik tamu di layar venue dikirim ke server agar tampil di atas avatar bagi tamu lain (hanya tamu tautan umum) */
    var nmv = String(S.name || "").trim().slice(0, 40);
    if (nmv && nmv !== sentName) { sentName = nmv; rpc("live_set_name", { p_token: TOKEN, p_name: nmv }).then(function (ok) { if (ok === null || ok === undefined) sentName = ""; }, function () { sentName = ""; }); }
    rpc("live_sync", args).then(function (r) {
      syncBusy = false; if (!r) return;
      if (r.online === -1) { clearInterval(hb); clearInterval(poll); stopSync(); block("Anda keluar dari ruangan (ditutup atau diblokir oleh penyelenggara)."); return; }
      setOnline(r.online); applyPeers(r.peers || []);
    }, function () { syncBusy = false; });
  });
  try { document.addEventListener("visibilitychange", function () { if (!document.hidden && typeof syncTick === "function") syncTick(); }); } catch (e) { }
  var applyPeers = safe(function (L) {
    var live = {};
    L.forEach(function (p) {
      if (!p || !p.id || typeof p.x !== "number" || typeof p.z !== "number") return;
      live[p.id] = 1; var e = peers[p.id];
      if (!e) {
        var g = p.av && AV[p.av.g] && AV[p.av.g][p.av.i] ? p.av : { g: S.g, i: 0 };
        if (!AV[g.g] || !AV[g.g][g.i]) return;
        e = ent(String(p.name || "Tamu").slice(0, 40), AV[g.g][g.i], p.x, p.z); peers[p.id] = e;
      }
      e.nbx = p.x; e.nbz = p.z;
    });
    /* toleransi: avatar baru dihapus setelah 4 sinkron berturut-turut tidak melihatnya (hindari berkedip akibat satu respons terlewat/terlambat) */
    Object.keys(peers).forEach(function (id) { if (live[id]) { peers[id].miss = 0; return; } peers[id].miss = (peers[id].miss || 0) + 1; if (peers[id].miss >= 4) dropPeer(id); });
  });
  var stepPeers = safe(function (t) {
    var dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 0.016; lastT = t;
    Object.keys(peers).forEach(function (id) {
      var e = peers[id], dx = e.nbx - e.g.position.x, dz = e.nbz - e.g.position.z, dist = Math.sqrt(dx * dx + dz * dz);
      if (!isFinite(dist)) return;
      if (dist > 12) { e.g.position.x = e.nbx; e.g.position.z = e.nbz; e.mv = 0; return; }
      if (dist > 0.15 && typeof move === "function") move(e, dx / dist, dz / dist, Math.min(dist, 3.2 * dt)); else e.mv = 0;
    });
    raf = requestAnimationFrame(stepPeers);
  });
  var stripDemo = safe(function () {
    if (typeof bots !== "undefined") {
      bots.forEach(function (b) { try { if (b.el) b.el.remove(); if (typeof sc !== "undefined" && b.g) sc.remove(b.g); } catch (e) { } });
      if (typeof ents !== "undefined") { var drop = bots.slice(); for (var i = ents.length - 1; i >= 0; i--) if (drop.indexOf(ents[i]) > -1) ents.splice(i, 1); }
      bots.length = 0;
    }
    var l = $("#log"); if (l) l.innerHTML = "";
    var oa = window.addChat; window.addChat = function (e) { if (!e) return; return oa.apply(this, arguments); };
  });

  /* ---- chat ---- */
  function ownName() { return (typeof S !== "undefined" && S.name) || "Saya"; }
  function showMsg(m) {
    var l = $("#log"); if (!l) return; var t = new Date(m.created_at || Date.now());
    var e = d.createElement("div"); e.className = "m"; e.innerHTML = "<div><b>" + esc2(m.name) + "</b>" + esc2(m.body) + " <i>" + esc2(isNaN(t) ? "" : t.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })) + "</i></div>";
    l.appendChild(e); l.scrollTop = l.scrollHeight;
  }
  var pollChat = safe(function () {
    rpc("live_chat_list", { p_token: TOKEN }).then(function (L) {
      (L || []).forEach(function (m) {
        if (m.status !== "visible") return;
        if (mine[m.id]) { if (!mine[m.id].shown && typeof P !== "undefined" && P && window.addChat) { mine[m.id].shown = 1; window.addChat(P, m.body); } return; }
        if (seen[m.id]) return; seen[m.id] = 1; showMsg(m);
      });
    }, function () { });
  });
  var sendChat = safe(function () {
    var i = $("#ci"), t = (i.value || "").trim(); if (!t || !joined) return;
    i.value = ""; var emo = $("#emo"); if (emo) emo.style.display = "none";
    rpc("live_chat_send", { p_token: TOKEN, p_body: t }).then(function (r) {
      if (!r || !r.ok) { i.value = t; toast(MSG[r && r.reason] || "Pesan gagal terkirim.", true); return; }
      mine[r.id] = { shown: 0 }; seen[r.id] = 1;
      if (r.status === "visible") { mine[r.id].shown = 1; if (typeof P !== "undefined" && P) window.addChat(P, t); }
      else if (r.status === "pending") toast("Pesan Anda menunggu persetujuan moderator.");
      else toast("Pesan Anda tidak dapat ditampilkan.", true);
    }, function () { i.value = t; toast("Pesan gagal terkirim. Periksa koneksi.", true); });
  });

  /* ---- interaksi (dibangun dari konfigurasi admin) ---- */
  var buildBars = safe(function () {
    var bar = $("#rxs"); if (!bar) return; bar.innerHTML = "";
    (CFG.interactions || []).forEach(function (it) {
      var b = d.createElement("button"); b.type = "button"; b.setAttribute("data-ik", it.key); b.setAttribute("aria-label", it.label); b.title = it.label; b.textContent = it.emoji;
      var n = d.createElement("span"); n.textContent = "0"; b.appendChild(n);
      b.onclick = function () {
        rpc("live_interact", { p_token: TOKEN, p_key: it.key }).then(function (r) {
          if (!r || !r.ok) { if (r && r.reason !== "terlalu_cepat") toast(MSG[r.reason] || "Gagal.", true); return; }
          n.textContent = String((+n.textContent || 0) + 1); if (typeof P !== "undefined" && P && window.react) window.react(P, it.emoji);
        }, function () { });
      };
      bar.appendChild(b);
    });
  });

  /* ---- mini game (kuis & tap) ---- */
  var buildGames = safe(function () {
    var gs = (CFG.games || []).filter(function (g) { return g.kind === "trivia" || g.kind === "tap"; }); CFG.playable = gs;
    var nav = $("#ml"); if (!gs.length || !nav || $("#nmb-gm")) return;
    var ref = nav.querySelector("button"), b = d.createElement("button"); if (ref) b.className = ref.className; b.id = "nmb-gm"; b.type = "button"; b.textContent = "Mini Game"; b.onclick = function () { gameList(); var m = $("#map"); if (m) m.classList.add("c"); }; nav.appendChild(b);
  });
  function modal(title, html) { if (typeof openM === "function") openM(title, html); }
  function gameList() {
    modal("🎮 Mini Game", "<div>" + (CFG.playable || []).map(function (g, i) { return '<button class="btn" type="button" data-nmb="play" data-i="' + i + '" style="display:block;width:100%;margin:6px 0">' + esc2(g.name) + "</button>"; }).join("") + "</div>");
  }
  var G = null;
  function play(i) {
    var g = CFG.playable[i]; if (!g) return; G = { g: g, qi: 0, ans: [], taps: 0, left: 0 };
    if (g.kind === "trivia") question(); else tapGame();
  }
  function question() {
    var g = G.g, qs = (g.config && g.config.questions) || [], q = qs[G.qi];
    if (!q) { return rpc("live_game_submit", { p_token: TOKEN, p_game: g.key, p_answers: G.ans }).then(function (r) { result(r); }, function () { toast("Skor gagal dikirim.", true); }); }
    modal(g.name, "<p><b>" + (G.qi + 1) + "/" + qs.length + "</b> " + esc2(q.q) + "</p>" + (q.options || []).map(function (o, j) { return '<button class="btn g" type="button" data-nmb="ans" data-j="' + j + '" style="display:block;width:100%;margin:6px 0">' + esc2(o) + "</button>"; }).join(""));
  }
  function tapGame() {
    var g = G.g, secs = (g.config && g.config.seconds) || 20; G.left = secs;
    modal(g.name, '<p>Ketuk tombol sebanyak mungkin dalam <b id="nmb-t">' + secs + '</b> detik.</p><button class="btn" type="button" id="nmb-tap" data-nmb="tap" style="width:100%;padding:28px;font-size:22px">Ketuk! <span id="nmb-c">0</span></button>');
    G.timer = setInterval(function () { G.left--; var t = $("#nmb-t"); if (t) t.textContent = Math.max(0, G.left); if (G.left <= 0) { clearInterval(G.timer); rpc("live_game_submit", { p_token: TOKEN, p_game: g.key, p_score: Math.min(G.taps, g.points_max) }).then(result, function () { toast("Skor gagal dikirim.", true); }); } }, 1000);
  }
  function result(r) {
    if (!r || !r.ok) { modal("Hasil", "<p>" + esc2(r && r.reason === "game_tidak_aktif" ? "Game ini sudah tidak aktif." : "Skor tidak dapat disimpan.") + "</p>"); return; }
    rpc("live_leaderboard", { p_token: TOKEN, p_game: G.g.key }).then(function (L) {
      modal("Hasil", "<p>Skor Anda: <b>" + esc2(r.score) + "</b> · Terbaik: <b>" + esc2(r.best) + "</b></p><h3>Papan skor</h3><ol>" + (L || []).map(function (x) { return "<li>" + esc2(x.name) + " — " + esc2(x.score) + "</li>"; }).join("") + '</ol><button class="btn g" type="button" data-nmb="list">Kembali</button>');
    }, function () { });
  }
  d.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-nmb]"); if (!b) return; var k = b.getAttribute("data-nmb");
    if (k === "play") play(+b.getAttribute("data-i")); else if (k === "list") gameList();
    else if (k === "ans" && G) { G.ans.push(+b.getAttribute("data-j")); G.qi++; question(); }
    else if (k === "tap" && G) { G.taps++; var c = $("#nmb-c"); if (c) c.textContent = G.taps; }
  });

  /* saat tamu masuk (spawnMe), pasang dekor di tick yang sama; bila belum siap, tahan tampilan sampai selesai */
  try { var is0 = window.initScene; if (typeof is0 === "function") window.initScene = function () { try { if (decorPending || tintPending) veilOn(); } catch (e) { } return is0.apply(this, arguments); }; } catch (e) { }
  try { var sm0 = window.spawnMe; if (typeof sm0 === "function") window.spawnMe = function () { var r = sm0.apply(this, arguments); try { if (decorPending || tintPending) { veilOn(); tryDecor(); } } catch (e) { } return r; }; } catch (e) { }
  /* ---- pasang ---- */
  if (DEMO) {
    rpc("live_theme_demo", { p_key: DEMO }).then(function (t) {
      if (!t) { themeDone = true; settle(); return; } THEME = t; applyConfig({ venue: { areas: t.areas || [] }, features: {} }); applyTheme(t); themeDone = true; settle();
      var iv = setInterval(function () {
        if (typeof P !== "undefined" && P) {
          clearInterval(iv); try { applyIdentity(); } catch (e) { } tryDecor(); var di = setInterval(function () { if (!decorPending && !tintPending) clearInterval(di); else tryDecor(); }, 500); setTimeout(function () { clearInterval(di); }, 20000);
          setTimeout(function () { hideMenu(); relabelMenu(); }, 600);
        }
      }, 100);
    }, function () { themeDone = true; settle(); });
    return;
  }
  rpc("live_config", { p_token: TOKEN }).then(function (c) {
    if (!c) { var n1 = $("#n1"); if (n1) n1.disabled = true; veilOff(); block(MSG.token_tidak_valid); return; }
    if (!c.enabled) { veilOff(); block(MSG.dimatikan); return; }
    applyConfig(c); loadContent();
    rpc("live_theme", { p_token: TOKEN }).then(function (t) { THEME = t; applyTheme(t); themeDone = true; settle(); }, function () { themeDone = true; settle(); });
    var iv = setInterval(function () {
      if (typeof P !== "undefined" && P) {
        clearInterval(iv); join(); if (THEME) try { applyIdentity(); } catch (e) { } tryDecor(); var di = setInterval(function () { if (!decorPending && !tintPending) clearInterval(di); else tryDecor(); }, 500); setTimeout(function () { clearInterval(di); }, 20000);
        var sb = $("#sb"), ci = $("#ci"); if (sb) sb.onclick = sendChat; if (ci) ci.onkeydown = function (e) { if (e.key === "Enter") sendChat(); };
      }
    }, 100);
  }, function () { veilOff(); toast("Tidak dapat terhubung ke server. Mode demo tetap berjalan.", true); });
  addEventListener("pagehide", function () { if (joined) try { fetch(C.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/live_leave", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", apikey: C.SUPABASE_ANON_KEY, Authorization: "Bearer " + C.SUPABASE_ANON_KEY }, body: JSON.stringify({ p_token: TOKEN }) }); } catch (e) { } });
})();
