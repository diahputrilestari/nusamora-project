/* NusaMora Invite 2D: boot (sama dengan skrip inline undangan.html), dipisah agar halaman bisa memakai CSP tanpa
   'unsafe-inline' (Next: /<slug> dan /assets/invite/frame.html untuk pratinjau draft). */
/* Boot: data undangan -> paket tema (content.theme, lalu template_id, lalu tema bawaan) -> render oleh engine 2D universal. */
(function () {
  var NI = window.NMInvite, app = document.getElementById("app");
  function sbw() { document.documentElement.style.setProperty("--sbw", (innerWidth - document.documentElement.clientWidth) + "px"); }
  function fail(e) {
    var m = (e && e.message) || "", login = m === "perlu_masuk";
    var t = login ? ["Masuk dulu", "Pratinjau undangan hanya bisa dibuka oleh pemiliknya. Silakan masuk ke akun NusaMora Anda.", (window.NM_CONFIG && NM_CONFIG.LOGIN_PATH || "/masuk") + "?next=" + encodeURIComponent(location.pathname + location.search), "Masuk"]
      : m === "config" ? ["Belum siap", "Konfigurasi layanan undangan belum lengkap.", "/", "Ke NusaMora"]
      : /fetch|network|Failed/i.test(m) ? ["Tidak bisa terhubung", "Periksa koneksi internet Anda, lalu muat ulang halaman ini.", location.href, "Muat ulang"]
      : ["Undangan tidak ditemukan", "Undangan ini belum dipublikasikan, sudah berakhir masa aktifnya, atau alamatnya salah ketik.", "/", "Ke NusaMora"];
    NI.theme.load([]).then(NI.theme.apply).catch(function () {}).then(function () {
      app.innerHTML = '<div class="boot"><div><div class="bl">' + NI.theme.orn("bloom") + "</div><h1>" + t[0] + "</h1><p>" + t[1] + '</p><a href="' + t[2] + '">' + t[3] + "</a></div></div>";
    });
  }
  NI.data.resolve().then(function (r) {
    /* Undangan Luxe (Live Guest): link pribadi tamu (?t=<token>) dibuka di venue 3D. */
    try { var tk = new URLSearchParams(location.search).get("t"); if (r.experience === "live" && tk && /^[0-9a-f]{32}$/.test(tk)) { location.replace("/live/?t=" + tk); return new Promise(function () {}); } } catch (e) {}
    /* Tautan umum /<slug> pada paket Luxe (tanpa ?t=): masuk venue sebagai tamu umum. Token tamu umum dibuat server (live_public_entry) dan
       disimpan di browser agar kunjungan berikutnya memakai identitas yang sama. Gagal apa pun (fungsi belum ada, batas laju, ruangan penuh): tetap tampil 2D. */
    var pubP = null;
    try {
      var C0 = window.NM_CONFIG || {}, sl = r.vm && r.vm.slug, has = new URLSearchParams(location.search).get("t");
      if (r.experience === "live" && !has && r.vm.mode === "live" && sl && C0.SUPABASE_URL && C0.SUPABASE_ANON_KEY) {
        var key = "nm:lt2:" + sl, saved = null; try { saved = localStorage.getItem(key); } catch (e) {}
        pubP = (saved && /^[0-9a-f]{32}$/.test(saved) ? Promise.resolve(saved)
          : fetch(C0.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/live_public_entry", { method: "POST", credentials: "omit", referrerPolicy: "no-referrer", headers: { apikey: C0.SUPABASE_ANON_KEY, Authorization: "Bearer " + C0.SUPABASE_ANON_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ p_slug: sl }) })
            .then(function (x) { return x.ok ? x.json() : null; })
            .then(function (tk) { if (typeof tk === "string" && /^[0-9a-f]{32}$/.test(tk)) { try { localStorage.setItem(key, tk); } catch (e) {} return tk; } return null; }))
          .catch(function () { return null; });
      }
    } catch (e) { pubP = null; }
    var cont = function () {
    /* Tautan pribadi tamu (?t=<token>, dari Manajemen Tamu): catat "dibuka" lewat RPC guest_open. Tidak menunda render. */
    try {
      var gt = new URLSearchParams(location.search).get("t"), C = window.NM_CONFIG || {};
      if (r.vm.mode === "live" && gt && /^[0-9a-f]{32}$/.test(gt) && C.SUPABASE_URL && C.SUPABASE_ANON_KEY)
        fetch(C.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/guest_open", { method: "POST", credentials: "omit", referrerPolicy: "no-referrer", headers: { apikey: C.SUPABASE_ANON_KEY, Authorization: "Bearer " + C.SUPABASE_ANON_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ p_token: gt }) }).catch(function () {});
    } catch (e) {}
    return NI.theme.load([r.vm.theme, r.template]).then(function (pack) {
      // demo: pakai data contoh yang sesuai kategori tema (mis. tema ulang tahun)
      var cats = pack.categories || [];
      if (r.vm.mode === "demo" && cats.length && cats.indexOf(r.vm.category) < 0) r = NI.data.demo(pack.id, cats[0], pack.demo);
      NI.theme.apply(pack); NI.engine.render(app, r.vm, pack); sbw(); addEventListener("resize", sbw);
    });
    };
    return pubP ? pubP.then(function (tk) { if (tk) { location.replace("/live/?t=" + tk); return new Promise(function () {}); } return cont(); }) : cont();
  }).catch(fail);
})();
