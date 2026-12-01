(function () {
  "use strict";
  var d = document, $ = function (s, r) { return (r || d).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var C = window.NM_CONFIG || {};
  var sb = (C.SUPABASE_URL && C.SUPABASE_ANON_KEY && window.supabase) ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, storage: C.AUTH_STORAGE || undefined } }) : null;
  var PAGE = d.body.dataset.page, view = $("#view"), U = null;
  var CATS = [["wedding", "Wedding"], ["engagement", "Engagement"], ["birthday", "Birthday"], ["graduation", "Graduation"], ["aqiqah", "Aqiqah"], ["seminar", "Seminar & Workshop"], ["corporate", "Corporate Event"], ["other", "Lainnya"]];
  var CATN = {}; CATS.forEach(function (c) { CATN[c[0]] = c[1]; });
  var CATD = { wedding: "Akad, resepsi, dan hari bahagia.", engagement: "Lamaran dan pertunangan.", birthday: "Ulang tahun dan perayaan.", graduation: "Wisuda dan kelulusan.", aqiqah: "Syukuran kelahiran.", seminar: "Seminar, workshop, dan pelatihan.", corporate: "Acara perusahaan dan peluncuran.", other: "Acara lain yang ingin Anda rayakan." };
  /* Tiga paket = tiga jenis produk. Harga & masa aktif dibaca dari tabel plans; teks di bawah hanya deskripsi produk. */
  var PK = {
    essential: { name: "Essential", kind: "Undangan digital 2D", icon: "2D", desc: "Undangan berbasis website 2D yang ringan, cepat dibuka, dan mudah dibagikan.", feats: ["Template website 2D", "Editor teks, foto, musik, dan warna", "RSVP dan buku ucapan", "Hitung mundur dan lokasi peta", "Galeri foto", "Statistik tamu"], gal: 10 },
    signature: { name: "Signature", kind: "Undangan 3D Cinematic", icon: "3D", desc: "Film pembuka sinematik: scene 3D, gerakan kamera, animasi, dan musik yang membuat tamu terkesan.", feats: ["Template 3D cinematic", "Editor scene, background, dan objek 3D", "Pengaturan kamera dan animasi", "Teks dan efek sinematik", "RSVP dan buku ucapan", "Statistik tamu"], gal: 20 },
    luxe: { name: "Luxe", kind: "Undangan 3D Live Guest", icon: "Live", desc: "Venue virtual 3D tempat tamu memilih avatar, berjalan-jalan, dan menyapa secara langsung.", feats: ["Virtual venue 3D interaktif", "Avatar dan pemilihan karakter tamu", "Dekorasi, area resepsi, dan area kuliner", "Photo booth dan galeri di venue", "Fitur interaktif Live Guest", "Statistik tamu"], gal: 40 }
  };
  var PKS = ["essential", "signature", "luxe"];
  /* Perbandingan fitur (urutan kolom = PKS). 1 = termasuk, 0 = tidak termasuk. Masa aktif, galeri, dan harga selalu dari tabel plans. */
  var CMP = [["Website undangan 2D", [1, 0, 0]], ["Cinematic 3D", [0, 1, 0]], ["Virtual Venue", [0, 0, 1]], ["Avatar tamu", [0, 0, 1]], ["RSVP", [1, 1, 1]], ["Buku ucapan", [1, 1, 1]], ["Statistik tamu", [1, 1, 1]]];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toast(t, k) { var e = d.createElement("div"); e.className = "toast " + (k || ""); e.setAttribute("role", k === "bad" ? "alert" : "status"); e.textContent = t; $("#toasts").appendChild(e); setTimeout(function () { e.remove(); }, 4500); }
  /* Progress: 7 tahap. cur = indeks tahap aktif (0-6). */
  var STEP_L = ["Paket", "Kategori", "Template", "Link", "Isi Undangan", "Preview", "Checkout"];
  function steps(cur, pkg) {
    return '<div class="pkbar">' + (pkg && PK[pkg] ? '<span class="pkchip"><i>' + PK[pkg].icon + "</i>Paket " + PK[pkg].name + " &middot; " + PK[pkg].kind + "</span>" : "") + '<span class="stn">Langkah ' + (cur + 1) + " dari " + STEP_L.length + " &middot; " + STEP_L[cur] + "</span></div>" +
      '<ol class="stp s7" aria-label="Tahapan pembuatan undangan">' + STEP_L.map(function (l, i) { return '<li class="' + (i < cur ? "done" : i === cur ? "cur" : "") + '"' + (i === cur ? ' aria-current="step"' : "") + "><span>" + l + "</span></li>"; }).join("") + "</ol>";
  }
  function note(t, p, cta) { return '<div class="fw narrow"><div class="card"><div class="empty"><span class="ico"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg></span><h3>' + esc(t) + "</h3><p>" + esc(p) + "</p>" + (cta || "") + "</div></div></div>"; }
  function nextUrl() { return location.pathname + location.search; }
  var ERR = { akun_tidak_aktif: "Akun Anda sedang dinonaktifkan, jadi belum bisa membuat undangan atau membayar. Hubungi tim NusaMora.", avatar_tidak_valid: "Avatar yang dipilih tidak tersedia untuk tema ini. Pilih avatar lain.", slug_digunakan: "URL ini sudah digunakan. Coba yang lain.", slug_dicadangkan: "URL ini dicadangkan sistem. Pilih yang lain.", slug_tidak_valid: "Format URL belum benar.", batas_draft: "Anda sudah memiliki 20 draft. Selesaikan atau hapus draft lama dulu.", akun_ditangguhkan: "Akun Anda sedang ditangguhkan.", template_tidak_valid: "Template tidak tersedia.", kategori_tidak_valid: "Kategori tidak valid.", kategori_tidak_cocok: "Template ini tidak tersedia untuk kategori tersebut.", tidak_ditemukan: "Undangan tidak ditemukan.", tidak_dapat_diubah: "Undangan ini tidak dapat diubah.", foto_tidak_valid: "Foto tidak valid.", konten_tidak_valid: "Isi undangan terlalu besar.", konten_tidak_sesuai_paket: "Isi undangan tidak sesuai dengan paket Anda, atau pengaturan paket di basis data belum diperbarui. Hubungi tim NusaMora.", opsi_tidak_didukung: "Pilihan tersebut tidak didukung template ini." };
  function errText(e) { var m = (e && e.message) || ""; return ERR[m] || (/fetch|network/i.test(m) ? "Tidak bisa terhubung. Periksa koneksi internet." : "Terjadi kendala. Coba lagi."); }
  function ids(a) { return (Array.isArray(a) ? a : []).map(function (x) { return typeof x === "string" ? x : x.id; }); }
  function opts(a) { return (Array.isArray(a) ? a : []).map(function (x) { return typeof x === "string" ? [x, x] : [x.id, x.name || x.id]; }); }
  function pkgOk(p) { return PKS.indexOf(p) > -1 ? p : ""; }
  var PCOL = { lavender: ["#9673D0", "#EEE9FA", "Lavender"], blush: ["#D98FA0", "#FBEAEF", "Blush"], sage: ["#6F9A78", "#EAF2EA", "Sage"], gold: ["#B8893C", "#F7EFD9", "Emas"] };
  var FONTS = { romantic: ["'Cormorant Garamond',Georgia,serif", "Romantis"], classic: ["'Playfair Display',Georgia,serif", "Klasik"], modern: ["'Plus Jakarta Sans',system-ui,sans-serif", "Modern"] };
  var CAMN = { orbit: "Orbit", dolly: "Dolly maju", crane: "Crane naik", static: "Statis" }, INTN = { fade: "Fade", zoom: "Zoom", flythrough: "Fly-through" }, PARN = { none: "Tanpa efek", petals: "Kelopak bunga", fireflies: "Kunang-kunang" }, GRN = { warm: "Hangat", cool: "Sejuk", soft: "Lembut" };

  /* Template dibaca dari DB dan selalu difilter menurut paket. */
  /* URL aset template di database bisa masih memakai domain hosting lama (*.hostingersite.com), yang kini tidak dapat diakses.
     Jadikan same-origin (nusamora.com). Mesin demo Essential lama (/assets-essential/invite/index) sudah digantikan oleh /preview?demo=<slug>. */
  var LEGACY_HOST = /^https?:\/\/[a-z0-9-]+\.hostingersite\.com(?=[\/?#]|$)/i;
  /* Thumbnail/aset tema Essential lama (/assets-essential/invite/themes/...) kini berada di /assets/invite/themes/... */
  function localUrl(u) { return typeof u === "string" ? u.replace(LEGACY_HOST, "").replace(/^(\/assets\/img\/live-[a-z0-9-]+\.webp)$/, "$1?v=3").replace(/^\/assets-essential\/invite\/themes\//, "/assets/invite/themes/") : ""; }
  function demoUrl(u, slug) { u = localUrl(u); return (!u || /^\/assets-essential\/invite\/(index|$)/.test(u)) ? "/preview?demo=" + encodeURIComponent(slug) : u; }
  function mapT(t) { return { slug: t.slug, name: t.name, desc: t.description || "", img: localUrl(t.thumbnail_url), demo: demoUrl(t.preview_url, t.slug), pkg: t.package_type, cats: t.categories || [], caps: t.capabilities || {}, created: t.created_at || "", themeKey: t.theme_key || "", culture: String(((t.capabilities || {}).culture) || ""), palettes: Array.isArray((t.capabilities || {}).palettes) ? t.capabilities.palettes : [] }; }
  var TSEL = "slug,name,description,thumbnail_url,preview_url,package_type,categories,capabilities,created_at,theme_key";
  /* Undangan 2D universal: template Essential dengan capabilities.engine = "universal-2d" dirender oleh /undangan (assets/invite).
     Daftar tema dibaca dari assets/invite/themes/index.json, jadi menambah tema tidak perlu mengubah file ini. */
  var T2D = { list: [], ids: {}, aliases: {}, def: "" }, t2dP = null;
  function loadThemes2D() {
    return t2dP || (t2dP = fetch("/assets/invite/themes/index.json").then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (ix) {
      T2D.list = (ix.themes || []).filter(function (t) { return /^[a-z0-9-]+$/.test(t.id || ""); }); T2D.aliases = ix.aliases || {}; T2D.def = ix.default || (T2D.list[0] || {}).id || "";
      T2D.list.forEach(function (t) { T2D.ids[t.id] = t; }); return T2D;
    }));
  }
  function themeId(x) { x = T2D.aliases[x] || x; return x && T2D.ids[x] ? x : ""; }
  /* Tema mesin 2D untuk sebuah template: theme_key, slug, atau slug tanpa awalan "nusa-" (mis. nusa-dino-adventure -> dino-adventure). */
  function engTheme(tpl) { return tpl ? (themeId(tpl.themeKey) || themeId(tpl.slug) || themeId(String(tpl.slug || "").replace(/^nusa-/, ""))) : ""; }
  function isEngine(tpl) { return !!(tpl && tpl.caps && tpl.caps.engine === "universal-2d"); }
  function themeThumb(t) { return "/assets/invite/themes/" + t.id + "/" + (t.thumb || "thumb.webp"); }

  function loadTemplates(pkg) { return sb.from("templates").select(TSEL).eq("status", "published").eq("package_type", pkg).order("sort").then(function (r) { return r.error || !r.data ? [] : r.data.map(mapT); }, function () { return []; }); }
  /* Tema (set aset) per template; gagal/belum ada tabel -> tanpa tema, alur lama tetap jalan. */
  function loadThemes(slugs) { if (!slugs.length) return Promise.resolve({}); return sb.rpc("get_template_themes", { p_templates: slugs }).then(function (r) { return r.error || !r.data || typeof r.data !== "object" ? {} : r.data; }, function () { return {}; }); }
  /* Jumlah undangan aktif per template (agregat, tanpa data pribadi). RPC belum ada / gagal -> {} (tidak ada label Populer). */
  /* Penanda template (unggulan, rekomendasi, bahasa) dari admin. RPC belum ada / gagal -> {} (tanpa penanda). */
  function loadFlags() { return sb.rpc("template_flags").then(function (r) { return r.error || !r.data || typeof r.data !== "object" ? {} : r.data; }, function () { return {}; }); }
  function loadPopularity() { return sb.rpc("template_popularity").then(function (r) { return r.error || !r.data || typeof r.data !== "object" ? {} : r.data; }, function () { return {}; }); }
  var NEW_DAYS = 30, POP_MIN = 3;
  function themePick(t, th) { if (!th || !th.length) return ""; return '<fieldset class="thm"><legend>Pilih tema</legend>' + th.map(function (x, i) { return '<label class="thc"><input type="radio" name="th-' + esc(t.slug) + '" data-th="' + esc(t.slug) + '" value="' + esc(x.slug) + '"' + (i === 0 ? " checked" : "") + "><span>" + esc(x.name) + "</span></label>"; }).join("") + "</fieldset>"; }
  function loadTemplate(slug) { return sb.from("templates").select(TSEL).eq("slug", slug).maybeSingle().then(function (r) { return r.data ? mapT(r.data) : null; }, function () { return null; }); }
  /* Pilihan avatar mempelai = aset yang diunggah admin untuk template + tema undangan (RPC template_avatar_options). */
  function loadAvatarOpts(slug, theme) { return sb.rpc("template_avatar_options", { p_slug: slug, p_theme: theme || null }).then(function (r) { return r.error || !Array.isArray(r.data) ? null : r.data; }, function () { return null; }); }
  var IMGT = { png: 1, jpg: 1, jpeg: 1, webp: 1, gif: 1, svg: 1 };
  function avThumb(o) { var ty = String(o.type || "").toLowerCase(); return IMGT[ty] && /^(https?:\/\/|\/(?!\/))/i.test(o.url || "") ? '<img src="' + esc(o.url) + '" alt="" loading="lazy">' : '<span class="av3d" aria-hidden="true">3D</span>'; }
  function avatarBlock(x) {
    var A = x.av || {}, c = (x.c && x.c.avatars) || {}, parts = [["groom", "Mempelai pria"], ["bride", "Mempelai wanita"]].map(function (s) {
      var o = (A.options || []).filter(function (v) { return v.side === s[0] && (A.demo ? true : v.slot === c[s[0]]); })[0]; return o ? '<figure class="avp">' + avThumb(o) + "<figcaption><b>" + esc(s[1]) + "</b><span>" + esc(o.name || "") + "</span></figcaption></figure>" : "";
    }).join("");
    return parts ? '<section class="avb card"><h3>Avatar mempelai</h3><div class="avr">' + parts + "</div></section>" : "";
  }
  function loadPlansLegacy() { return sb.from("plans").select("id,name,price,duration_days,gallery_limit,allow_3d,allow_live_guest,features").eq("active", true).order("sort").then(function (r) { return r.data || []; }, function () { return []; }); }
  /* harga efektif (termasuk diskon terjadwal) dari server; bila fungsi belum ada, pakai tabel plans seperti sebelumnya */
  function loadPlans() { try { return Promise.resolve(sb.rpc("public_plans")).then(function (r) { var a = r && r.data; return Array.isArray(a) && a.length ? a : loadPlansLegacy(); }, loadPlansLegacy); } catch (e) { return loadPlansLegacy(); } }
  function prc(p) { return p.base_price && p.base_price > p.price ? "<s>" + rp(p.base_price) + "</s> " + rp(p.price) : rp(p.price); }
  function rp(n) { return "Rp" + Number(n || 0).toLocaleString("id-ID"); }

  /* ================= 1. PILIH PAKET ================= */
  function pagePaket() {
    var q = new URLSearchParams(location.search), want = pkgOk(q.get("paket"));
    Promise.all([loadPlans(), sb.from("profiles").select("plan").eq("id", U.id).maybeSingle().then(function (r) { return r.data && r.data.plan; }, function () { return null; })].concat(PKS.map(function (k) { return loadTemplates(k); }))).then(function (r) {
      var P = r[0], sel = want || pkgOk(r[1]) || "signature", by = {}, demo = {}, thumb = {}; P.forEach(function (p) { by[p.id] = p; });
      PKS.forEach(function (k, i) { var t = r[2 + i][0]; demo[k] = t ? t.demo : ""; thumb[k] = t && t.img ? { src: t.img, name: t.name } : null; });
      if (!P.length) { view.innerHTML = note("Paket belum tersedia", "Daftar paket belum dapat dimuat. Muat ulang halaman atau coba lagi nanti.", '<a class="btn" href="/paket">Muat ulang</a>'); return; }
      var shown = PKS.filter(function (k) { return by[k]; });
      function pkThumb(k, m) {
        var t = thumb[k], ph = '<span class="pk-ph" aria-hidden="true">' + esc(m.name) + "</span>";
        return '<span class="pk-th' + (t ? "" : " ph") + '">' + (t ? '<img src="' + esc(t.src) + '" width="960" height="540" loading="lazy" decoding="async" alt="Pratinjau template undangan digital ' + esc(m.name) + (t.name ? " - " + esc(t.name) : "") + '">' : ph) + "</span>";
      }
      function notIn(k) { var i = PKS.indexOf(k); return CMP.filter(function (c) { return !c[1][i]; }).map(function (c) { return c[0]; }); }
      function cmpTable() {
        var th = '<tr><th scope="col">Fitur</th>' + shown.map(function (k) { return '<th scope="col"' + (k === sel ? ' class="on"' : "") + ">" + PK[k].name + "</th>"; }).join("") + "</tr>";
        function yes(k) { return '<td class="y" data-label="' + PK[k].name + '"><span aria-hidden="true">\u2713</span><span class="sr">Termasuk</span></td>'; }
        function no(k) { return '<td class="n" data-label="' + PK[k].name + '"><span aria-hidden="true">\u2013</span><span class="sr">Tidak termasuk</span></td>'; }
        var rows = CMP.map(function (c) { return "<tr><th scope=\"row\">" + esc(c[0]) + "</th>" + shown.map(function (k) { return c[1][PKS.indexOf(k)] ? yes(k) : no(k); }).join("") + "</tr>"; }).join("");
        var nums = [["Masa aktif", function (p) { return p.duration_days + " hari"; }], ["Batas galeri foto", function (p) { return p.gallery_limit + " foto"; }], ["Harga", function (p) { return prc(p); }]].map(function (n) { return '<tr class="num"><th scope="row">' + n[0] + "</th>" + shown.map(function (k) { return '<td data-label="' + PK[k].name + '">' + n[1](by[k]) + "</td>"; }).join("") + "</tr>"; }).join("");
        return '<section class="cmpw card" aria-labelledby="cmp-h"><h2 id="cmp-h">Bandingkan fitur paket</h2><div class="cmps" tabindex="0" role="region" aria-labelledby="cmp-h"><table class="cmp"><thead>' + th + "</thead><tbody>" + rows + nums + "</tbody></table></div></section>";
      }
      function info() {
        return '<section class="pkinfo card" aria-labelledby="pki-h"><h2 id="pki-h">Informasi penting</h2><dl>' +
          "<dt>Harga</dt><dd>Harga yang tertera adalah total tagihan per undangan, tanpa biaya tambahan dari NusaMora. Jumlah yang Anda bayar sama dengan harga paket.</dd>" +
          "<dt>Masa aktif</dt><dd>Dihitung sejak pembayaran berhasil, sesuai jumlah hari pada paket. Setelah masa aktif berakhir, undangan tidak lagi dapat dibuka tamu.</dd>" +
          "<dt>Batas galeri</dt><dd>Jumlah foto galeri mengikuti paket yang dipilih dan berlaku sama di editor dan saat publikasi.</dd>" +
          "<dt>Ganti paket</dt><dd>Paket dapat diganti selama pesanan belum dibayar. Upgrade paket setelah undangan dipublikasikan belum tersedia; untuk paket lain, buat undangan baru.</dd></dl></section>";
      }
      function draw() {
        view.innerHTML = '<div class="fw">' + steps(0, "") + '<div class="hd"><h1>Pilih paket undangan Anda</h1><p>Setiap paket adalah jenis undangan yang berbeda, lengkap dengan template dan editornya sendiri. Bandingkan fiturnya, bukan hanya harganya.</p></div>' +
          '<div class="pkg3" role="radiogroup" aria-label="Pilih paket">' + shown.map(function (k) {
            var p = by[k], m = PK[k], ex = notIn(k);
            return '<div class="pkw"><label class="card pkc' + (k === sel ? " on" : "") + (k === "signature" ? " hot" : "") + '"><input type="radio" name="pk" value="' + k + '"' + (k === sel ? " checked" : "") + '>' + (k === "signature" ? '<span class="ribbon">Paling dipilih</span>' : "") +
              pkThumb(k, m) + '<span class="pk-ic">' + m.icon + '</span><h2>' + m.name + '</h2><b class="pk-kind">' + m.kind + '</b><p>' + m.desc + '</p><div class="pk-pr">' + prc(p) + "<small> / undangan</small></div>" + (p.discount ? '<div class="pk-du"><b>Promo: ' + esc(p.discount.name) + "</b></div>" : "") + "<div class=\"pk-du\">Aktif " + p.duration_days + " hari &middot; galeri maks. " + p.gallery_limit + " foto</div><ul>" + m.feats.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>" +
              (ex.length ? '<div class="pk-no"><b>Tidak termasuk:</b> ' + ex.map(esc).join(", ") + "</div>" : "") + "</label>" +
              '<a class="btn o pk-demo" href="/template?paket=' + k + '">Lihat katalog ' + m.name + "</a>"+ "</div>";
          }).join("") + "</div>" + cmpTable() + info() + '<div class="acts stk"><a class="btn o" href="/akun#undangan">Batal</a><button class="btn" type="button" id="go">Lanjut dengan paket ' + PK[sel].name + "</button></div></div>";
        $$(".pk-th img").forEach(function (im) { im.addEventListener("error", function () { var w = im.parentNode; w.classList.add("ph"); w.innerHTML = '<span class="pk-ph" aria-hidden="true">' + esc(w.closest(".pkc").querySelector("h2").textContent) + "</span>"; }); });
        $$("input[name=pk]").forEach(function (i) { i.addEventListener("change", function () { sel = i.value; try { sessionStorage.setItem("nm:paket", sel); } catch (e) { } draw(); var c = $("input[name=pk]:checked"); if (c) c.focus(); }); });
        $("#go").onclick = function () { location.href = "/template?paket=" + sel; };
      }
      draw();
    });
  }

  /* Ilustrasi garis per kategori (dipakai bila belum ada thumbnail template). Dekoratif, aria-hidden. */
  var CATI = {
    wedding: '<circle cx="24" cy="40" r="13"/><circle cx="40" cy="40" r="13"/><path d="M32 8l5 6-5 6-5-6z"/>',
    engagement: '<circle cx="32" cy="42" r="15"/><path d="M24 20l4-8h8l4 8-8 9z"/>',
    birthday: '<rect x="14" y="34" width="36" height="18" rx="3"/><path d="M14 43c6 4 10-4 18 0s12 4 18 0M32 24v10"/><path d="M32 12c3 4 3 7 0 9-3-2-3-5 0-9z"/>',
    graduation: '<path d="M4 26L32 12l28 14-28 14z"/><path d="M16 33v12c0 5 32 5 32 0V33M56 28v16"/>',
    aqiqah: '<path d="M42 10a22 22 0 1 0 10 34A18 18 0 0 1 42 10z"/><path d="M50 14l1.6 4 4 1.6-4 1.6L50 25l-1.6-3.8-4-1.6 4-1.6z"/>',
    seminar: '<rect x="25" y="8" width="14" height="26" rx="7"/><path d="M17 30a15 15 0 0 0 30 0M32 45v10M23 55h18"/>',
    corporate: '<rect x="16" y="8" width="32" height="46" rx="2"/><path d="M24 18h4M36 18h4M24 28h4M36 28h4M24 38h4M36 38h4M28 54v-8h8v8"/>',
    other: '<path d="M32 6l6 17 17 6-17 6-6 17-6-17-17-6 17-6z"/>'
  };
  function catIll(k) { return '<svg class="cgi-ill" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (CATI[k] || CATI.other) + "</svg>"; }

  /* ================= 2 + 3. KATEGORI lalu TEMPLATE ================= */
  function pageTemplate() {
    var q = new URLSearchParams(location.search), pkg = pkgOk(q.get("paket")), kat = CATN[q.get("kategori")] ? q.get("kategori") : "";
    if (!pkg) { location.replace("/paket"); return; }
    loadTemplates(pkg).then(function (T) {
      if (!kat) {
        view.innerHTML = '<div class="fw">' + steps(1, pkg) + '<div class="hd"><h1>Pilih kategori acara</h1><p>Kami hanya menampilkan template ' + esc(PK[pkg].kind) + " yang cocok dengan jenis acara Anda.</p></div>" +
          '<p class="cgsum">' + (function () { var av = CATS.filter(function (c) { return T.some(function (t) { return t.cats.indexOf(c[0]) > -1; }); }).length; return av + " dari " + CATS.length + " kategori sudah memiliki template untuk paket " + esc(PK[pkg].name) + "."; })() + "</p>" +
          '<div class="cg">' + CATS.map(function (c) {
            var L = T.filter(function (t) { return t.cats.indexOf(c[0]) > -1; }), n = L.length, img = n && L[0].img ? '<img src="' + esc(L[0].img) + '" alt="" loading="lazy" decoding="async">' : "";
            var im = '<div class="cgi-im' + (img ? " ph" : "") + '">' + (img || catIll(c[0])) + "</div>";
            if (!n) return '<div class="card cgi off" aria-disabled="true">' + im + '<div class="cgi-bd"><b>' + esc(c[1]) + "</b><span>" + esc(CATD[c[0]]) + '</span><em class="soon"><i aria-hidden="true"></i>Coming Soon<span class="sr"> (belum dapat dipilih)</span></em></div></div>';
            return '<a class="card cgi hov" href="/template?paket=' + pkg + "&kategori=" + c[0] + '">' + im + '<div class="cgi-bd"><b>' + esc(c[1]) + "</b><span>" + esc(CATD[c[0]]) + '</span><em class="cnt">' + n + " template tersedia</em></div></a>";
          }).join("") + '</div><div class="acts"><a class="btn o" href="' + (U ? "/paket?paket=" + pkg : "/#template") + '">Kembali</a></div></div>';
        return;
      }
      loadThemes(T.map(function (t) { return t.slug; })).then(function (TH) { return loadPopularity().then(function (POP) { return loadFlags().then(function (FL) { renderList(T, TH, POP, FL); }); }); });
    });
    function renderList(T, TH, POP, FL) {
      var PER = 9, PG = Math.max(1, parseInt(q.get("hal"), 10) || 1), F = { kat: kat, tema: q.get("f_tema") || "", budaya: q.get("f_budaya") || "", warna: q.get("f_warna") || "" };
      function uniq(a) { var o = [], seen = {}; a.forEach(function (x) { if (x[0] && !seen[x[0]]) { seen[x[0]] = 1; o.push(x); } }); return o; }
      var OPT = {
        kat: CATS.filter(function (c) { return T.some(function (t) { return t.cats.indexOf(c[0]) > -1; }); }),
        tema: uniq([].concat.apply([], T.map(function (t) { return (TH[t.slug] || []).map(function (x) { return [x.slug, x.name]; }); }))),
        budaya: uniq(T.map(function (t) { return [t.culture, t.culture]; })),
        warna: uniq([].concat.apply([], T.map(function (t) { return t.palettes.map(function (id) { return [id, (PCOL[id] && PCOL[id][2]) || id]; }); })))
      };
      var GL = { kat: "Kategori", tema: "Tema", budaya: "Budaya", warna: "Warna" };
      function match(t) {
        return (!F.kat || t.cats.indexOf(F.kat) > -1) && (!F.tema || (TH[t.slug] || []).some(function (x) { return x.slug === F.tema; })) && (!F.budaya || t.culture === F.budaya) && (!F.warna || t.palettes.indexOf(F.warna) > -1);
      }
      var top = T.map(function (t) { return [t.slug, Number(POP[t.slug]) || 0]; }).filter(function (x) { return x[1] >= POP_MIN; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 3).map(function (x) { return x[0]; });
      function label(t) {
        var fl = FL[t.slug] || {};
        if (fl.featured) return ["feat", "Unggulan"];
        if (fl.recommended) return ["rec", "Rekomendasi"];
        if (top.indexOf(t.slug) > -1) return ["pop", "Populer"];
        var ms = Date.parse(t.created); if (ms && Date.now() - ms >= 0 && Date.now() - ms <= NEW_DAYS * 864e5) return ["new", "Baru"];
        return null;
      }
      function chips(g) {
        if (!OPT[g].length || (g !== "kat" && OPT[g].length < 2)) return "";
        return '<div class="flt" role="group" aria-label="Filter ' + GL[g].toLowerCase() + '"><b>' + GL[g] + '</b><div class="chs">' +
          (g === "kat" ? "" : '<button type="button" class="ch" data-f="' + g + '" data-v="" aria-pressed="' + (!F[g]) + '">Semua</button>') +
          OPT[g].map(function (o) { return '<button type="button" class="ch" data-f="' + g + '" data-v="' + esc(o[0]) + '" aria-pressed="' + (F[g] === o[0]) + '">' + (g === "warna" && PCOL[o[0]] ? '<i style="background:' + PCOL[o[0]][0] + '"></i>' : "") + esc(o[1]) + "</button>"; }).join("") + "</div></div>";
      }
      function card(t) {
        var L = label(t), th = TH[t.slug] || [], cur = th[0], kk = F.kat || t.cats[0] || kat;
        return '<article class="card tc hov"><div class="im">' + (t.img ? '<img src="' + esc(t.img) + '" alt="Pratinjau template ' + esc(t.name) + '" loading="lazy" decoding="async">' : '<span class="noim" aria-hidden="true">' + PK[pkg].icon + "</span>") +
          '<span class="pkchip sm"><i>' + PK[pkg].icon + "</i>" + PK[pkg].name + "</span>" + (L ? '<span class="tlb ' + L[0] + '">' + L[1] + "</span>" : "") + '</div><div class="bd"><h2>' + esc(t.name) + '</h2>' +
          '<div class="tags">' + t.cats.map(function (c) { return '<span class="tag">' + esc(CATN[c] || c) + "</span>"; }).join("") + (t.culture ? '<span class="tag cul">' + esc(t.culture) + "</span>" : "") + ((FL[t.slug] || {}).languages || []).filter(function () { return ((FL[t.slug] || {}).languages || []).length > 1; }).map(function (l) { return '<span class="tag lang">' + esc(String(l).toUpperCase()) + "</span>"; }).join("") + "</div>" +
          "<p>" + esc(t.desc) + "</p>" + themePick(t, th) + (cur && cur.description ? '<p class="thd" data-thd="' + esc(t.slug) + '"><b>Tema ' + esc(cur.name) + ":</b> " + esc(cur.description) + "</p>" : "") +
          '<div class="two">' + (t.demo ? '<a class="btn o" target="_blank" rel="noopener" href="' + esc(t.demo) + '">Coba Demo</a>' : '<span class="btn o off" aria-disabled="true">Demo segera hadir</span>') +
          '<a class="btn" data-use="' + esc(t.slug) + '" href="/buat?paket=' + pkg + "&kategori=" + kk + "&template=" + encodeURIComponent(t.slug) + (cur ? "&tema=" + encodeURIComponent(cur.slug) : "") + '">Gunakan Template</a></div></div></article>';
      }
      function pager(n) {
        if (n < 2) return "";
        var w = [], i; for (i = 1; i <= n; i++) if (i === 1 || i === n || Math.abs(i - PG) <= 1) w.push(i); else if (w[w.length - 1] !== "…") w.push("…");
        return '<nav class="pgn" aria-label="Halaman template"><button type="button" class="btn o sm" data-pg="' + (PG - 1) + '"' + (PG < 2 ? " disabled" : "") + '>Sebelumnya</button>' +
          w.map(function (x) { return x === "…" ? '<span class="pgd" aria-hidden="true">…</span>' : '<button type="button" class="pgb" data-pg="' + x + '"' + (x === PG ? ' aria-current="page"' : "") + ' data-total="' + n + '" aria-label="Halaman ' + x + '">' + x + "</button>"; }).join("") +
          '<button type="button" class="btn o sm" data-pg="' + (PG + 1) + '"' + (PG >= n ? " disabled" : "") + ">Berikutnya</button></nav>";
      }
      function draw() {
        var list = T.filter(match).sort(pkg === "luxe" ? function (a, b) { var d = (Date.parse(b.created) || 0) - (Date.parse(a.created) || 0); return d || (T.indexOf(b) - T.indexOf(a)); } : function (a, b) { return (((FL[b.slug] || {}).featured ? 2 : 0) + ((FL[b.slug] || {}).recommended ? 1 : 0)) - (((FL[a.slug] || {}).featured ? 2 : 0) + ((FL[a.slug] || {}).recommended ? 1 : 0)); }), any = F.tema || F.budaya || F.warna, pages = Math.max(1, Math.ceil(list.length / PER)), from, shown;
        if (PG > pages) PG = pages; from = (PG - 1) * PER; shown = list.slice(from, from + PER);
        try { var u = new URL(location.href); u.searchParams.set("kategori", F.kat || ""); ["tema", "budaya", "warna"].forEach(function (g) { if (F[g]) u.searchParams.set("f_" + g, F[g]); else u.searchParams.delete("f_" + g); }); if (!F.kat) u.searchParams.delete("kategori"); if (PG > 1) u.searchParams.set("hal", PG); else u.searchParams.delete("hal"); history.replaceState(null, "", u.pathname + u.search); } catch (e) { }
        view.innerHTML = '<div class="fw">' + steps(2, pkg) + '<div class="hd"><h1>Pilih template' + (F.kat ? " " + esc(CATN[F.kat]) : "") + '</h1><p>Template ' + esc(PK[pkg].kind) + ". Coba demo, lalu gunakan yang paling mewakili cerita Anda.</p></div>" +
          '<div class="fltb card">' + ["kat", "tema", "budaya", "warna"].map(chips).join("") + '<div class="fltn" role="status" aria-live="polite">' + list.length + " template" + (pages > 1 ? " &middot; menampilkan " + (from + 1) + "&ndash;" + (from + shown.length) : "") + (any ? ' &middot; <button type="button" class="lnk" id="flt-reset">Reset filter</button>' : "") + "</div></div>" +
          (list.length ? '<div class="tg">' + shown.map(card).join("") + "</div>" + pager(pages) :
            '<div class="card"><div class="empty"><h3>' + (any ? "Tidak ada template yang cocok" : "Template " + esc(CATN[F.kat] || "") + " sedang disiapkan") + "</h3><p>" + (any ? "Coba ubah atau reset filter." : "Belum ada template " + esc(PK[pkg].kind) + " untuk kategori ini.") + "</p></div></div>") +
          '<div class="acts"><a class="btn o" href="/template?paket=' + pkg + '">Kembali ke kategori</a></div></div>';
        $$("[data-f]").forEach(function (b) { b.addEventListener("click", function () { F[b.dataset.f] = b.dataset.v; PG = 1; draw(); var n = $('[data-f="' + b.dataset.f + '"][data-v="' + b.dataset.v + '"]'); if (n) n.focus(); }); });
        var rs = $("#flt-reset"); if (rs) rs.addEventListener("click", function () { F.tema = F.budaya = F.warna = ""; PG = 1; draw(); });
        $$("[data-pg]").forEach(function (b) { b.addEventListener("click", function () { if (b.disabled) return; PG = Number(b.dataset.pg) || 1; draw(); var h = $(".fltb"); if (h && h.scrollIntoView) h.scrollIntoView({ block: "start" }); }); });
      }
      view.addEventListener("change", function (e) { var r = e.target.closest("input[data-th]"); if (!r) return; var a = $('[data-use="' + r.dataset.th + '"]'); if (a) a.href = a.href.replace(/&tema=[^&]*/, "") + "&tema=" + encodeURIComponent(r.value); var th = (TH[r.dataset.th] || []).filter(function (x) { return x.slug === r.value; })[0], p = $('[data-thd="' + r.dataset.th + '"]'); if (p && th) p.innerHTML = "<b>Tema " + esc(th.name) + ":</b> " + esc(th.description || ""); });
      draw();
    }
  }

  /* ================= 4. ATUR KATEGORI & LINK ================= */
  var SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  function slugCheckLocal(s) { if (!s) return { s: "idle" }; if (s.length < 3) return { s: "bad", m: "Minimal 3 karakter." }; if (s.length > 40) return { s: "bad", m: "Maksimal 40 karakter." }; if (!/^[a-z0-9-]+$/.test(s)) { var bad = s.replace(/[a-z0-9-]/g, "").split("").filter(function (c, i, a) { return a.indexOf(c) === i; }).join(" "); return { s: "bad", m: "Karakter tidak diperbolehkan: " + bad + " . Gunakan hanya huruf kecil, angka, dan tanda hubung (-)." }; } if (!SLUG_RE.test(s)) return { s: "bad", m: "Tanda hubung tidak boleh di awal, di akhir, atau berurutan." }; return { s: "ok" }; }
  function pageBuat() {
    var q = new URLSearchParams(location.search), pkg = pkgOk(q.get("paket")), tslug = q.get("template") || "", kat = q.get("kategori") || "";
    if (!pkg) { location.replace("/paket"); return; }
    Promise.all([loadTemplate(tslug), loadThemes(tslug ? [tslug] : [])]).then(function (z) { var t = z[0], TH = z[1][tslug] || [], tema = q.get("tema") || "";
      if (tema && !TH.some(function (x) { return x.slug === tema; })) tema = TH.length ? TH[0].slug : "";
      if (!t || t.pkg !== pkg) { view.innerHTML = note(t ? "Template tidak cocok dengan paket" : "Template belum dipilih", t ? "Template ini milik paket lain. Pelanggan hanya dapat memakai template sesuai paket yang dipilih." : "Pilih template terlebih dahulu sebelum mengatur link undangan.", '<a class="btn" href="/template?paket=' + pkg + '">Pilih Template</a>'); return; }
      if (t.cats.indexOf(kat) < 0) kat = t.cats[0];
      var saved = {}; try { saved = JSON.parse(sessionStorage.getItem("nm:buat:" + tslug) || "{}"); } catch (e) { }
      var back = "/template?paket=" + pkg + "&kategori=" + kat;
      view.innerHTML = '<div class="fw">' + steps(3, pkg) + '<div class="fc"><div class="card"><h1 style="font:700 clamp(26px,3.4vw,34px)/1.15 var(--display)">Atur Kategori &amp; Link Undangan</h1><p class="sub" style="margin-top:8px">Tentukan jenis acara dan alamat undangan yang mudah diingat tamu Anda.</p>' +
        '<form id="fb" novalidate><div class="f"><span class="lb" id="cat-l">Kategori acara</span><div class="catsum" id="catsum"><span class="tag" id="catv">' + esc(CATN[kat] || kat) + '</span>' + (t.cats.length > 1 ? '<button type="button" class="lnk" id="catchg" aria-expanded="false" aria-controls="catsel">Ubah</button>' : '<small class="sub">Sesuai template yang dipilih</small>') + '</div>' +
          (t.cats.length > 1 ? '<div class="seg catsel" id="catsel" role="radiogroup" aria-labelledby="cat-l" hidden>' + t.cats.map(function (c) { return '<label class="sgi"><input type="radio" name="catr" value="' + c + '"' + (c === kat ? " checked" : "") + "><span>" + esc(CATN[c] || c) + "</span></label>"; }).join("") + "</div>" : "") + "</div>" +
        (TH.length ? '<div class="f"><label for="thm">Tema</label><select id="thm">' + TH.map(function (x) { return '<option value="' + esc(x.slug) + '"' + (x.slug === tema ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") + '</select><small class="sub">Tema menentukan set ilustrasi dan dekorasi undangan.</small></div>' : "") +
        '<div class="f"><div class="hint"><b>Tips:</b> buat link yang singkat dan mudah diingat, misalnya <b>raka-sinta</b> atau <b>ulangtahun-sinta</b>. Link ini dipakai tamu untuk membuka undangan Anda.</div></div>' +
        '<div class="f"><label for="slug">Link undangan</label><div class="slug" id="sw"><span aria-hidden="true">nusamora.com/</span><input id="slug" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40" aria-describedby="sst" placeholder="nama-acara-anda" value="' + esc(saved.slug || "") + '"></div><div class="st" id="sst" role="status" aria-live="polite"></div><div class="sugg" id="sg"></div>' +
        '<ul class="rules" id="rules" aria-label="Aturan link"><li data-r="len"><i></i>3 sampai 40 karakter</li><li data-r="chars"><i></i>Hanya huruf kecil, angka, dan tanda hubung (-)</li><li data-r="edge"><i></i>Tidak diawali/diakhiri tanda hubung dan tanpa tanda hubung ganda</li></ul>' +
        '<div class="urlprev" id="up"><div><small>Link lengkap undangan Anda</small><code id="upc"></code></div><button type="button" class="btn o sm" id="cp" disabled>Salin link</button></div></div>' +
        '<div class="acts"><a class="btn o" href="' + back + '">Kembali</a><button class="btn" type="submit" id="nx" disabled>Selanjutnya</button></div></form></div>' +
        '<aside class="side-c"><div class="card mini"><span class="pkchip"><i>' + PK[pkg].icon + "</i>Paket " + PK[pkg].name + "</span>" + (t.img ? '<img src="' + esc(t.img) + '" alt="">' : "") + "<b>" + esc(t.name) + '</b><span class="sub">' + esc(PK[pkg].kind) + '</span><a href="' + back + '" style="color:var(--deep);font-weight:700;font-size:14px">Ganti template</a></div></aside></div></div>';
      var inp = $("#slug"), sw = $("#sw"), st = $("#sst"), nx = $("#nx"), tok = 0, timer = null, okSlug = "", BASE_URL = "https://nusamora.com/", cp = $("#cp"), cpT = null;
      function fullUrl(v) { return BASE_URL + v; }
      function drawUrl(v, can) { $("#upc").innerHTML = BASE_URL + (v ? "<b>" + esc(v) + "</b>" : '<b class="ph">nama-acara-anda</b>'); cp.disabled = !can; }
      function rules(v) {
        var R = { len: v.length >= 3 && v.length <= 40, chars: v.length > 0 && /^[a-z0-9-]+$/.test(v), edge: v.length > 0 && !/^-|-$|--/.test(v) };
        $$("#rules li").forEach(function (li) { li.className = !v ? "" : R[li.dataset.r] ? "y" : "n"; });
      }
      function copyText(txt) {
        if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(txt);
        return new Promise(function (res, rej) { var a = d.createElement("textarea"); a.value = txt; a.setAttribute("readonly", ""); a.style.cssText = "position:fixed;opacity:0"; d.body.appendChild(a); a.select(); try { d.execCommand("copy") ? res() : rej(); } catch (e) { rej(e); } a.remove(); });
      }
      cp.addEventListener("click", function () { if (cp.disabled) return; copyText(fullUrl(inp.value)).then(function () { cp.textContent = "Tersalin \u2713"; toast("Link disalin ke papan klip.", ""); clearTimeout(cpT); cpT = setTimeout(function () { cp.textContent = "Salin link"; }, 1800); }, function () { toast("Tidak bisa menyalin otomatis. Salin link secara manual.", "bad"); }); });
      var chg = $("#catchg"), csel = $("#catsel");
      if (chg) {
        chg.addEventListener("click", function () { var open = csel.hidden; csel.hidden = !open; chg.setAttribute("aria-expanded", String(open)); chg.textContent = open ? "Selesai" : "Ubah"; if (open) { var r = $("input[name=catr]:checked", csel); if (r) r.focus(); } });
        csel.addEventListener("change", function (e) { var r = e.target.closest("input[name=catr]"); if (!r) return; kat = r.value; $("#catv").textContent = CATN[kat] || kat; });
      }
      function setS(cls, html) { sw.className = "slug" + (cls ? " " + cls : ""); st.className = "st " + (cls || ""); st.innerHTML = html; }
      function check() {
        var v = inp.value, p = slugCheckLocal(v); okSlug = ""; nx.disabled = true; $("#sg").innerHTML = ""; rules(v); drawUrl(v, p.s !== "idle" && p.s !== "bad");
        try { sessionStorage.setItem("nm:buat:" + tslug, JSON.stringify({ slug: v })); } catch (e) { }
        if (p.s === "idle") return setS("", ""); if (p.s === "bad") return setS("bad", esc(p.m));
        var my = ++tok; setS("wait", '<i class="spin"></i> Memeriksa ketersediaan...');
        clearTimeout(timer); timer = setTimeout(function () {
          sb.rpc("slug_available", { p_slug: v }).then(function (r) {
            if (my !== tok) return; if (r.error) return setS("bad", "Tidak bisa memeriksa ketersediaan. Coba lagi sebentar.");
            var x = r.data || {};
            if (x.ok) { okSlug = v; nx.disabled = false; return setS("ok", "&#10003; nusamora.com/" + esc(v) + " tersedia"); }
            var msg = { digunakan: "URL ini sudah digunakan. Coba tambahkan nama lengkap atau tahun.", dicadangkan: "URL ini dicadangkan oleh sistem. Pilih yang lain.", format: "Format URL belum benar.", panjang: "Gunakan 3 sampai 40 karakter." }[x.reason] || "URL tidak dapat dipakai.";
            setS("bad", esc(msg)); cp.disabled = true; if (x.reason === "digunakan") $("#sg").innerHTML = [v + "-" + new Date().getFullYear(), v + "-undangan", "undangan-" + v].filter(function (s) { return s.length <= 40; }).map(function (s) { return '<button type="button" data-s="' + esc(s) + '">' + esc(s) + "</button>"; }).join("");
          }, function () { if (my === tok) setS("bad", "Tidak bisa terhubung. Periksa koneksi internet."); });
        }, 450);
      }
      inp.addEventListener("input", function () { var v = inp.value.toLowerCase().replace(/\s+/g, "-"); if (v !== inp.value) inp.value = v; check(); });
      $("#sg").addEventListener("click", function (e) { var b = e.target.closest("[data-s]"); if (b) { inp.value = b.dataset.s; check(); inp.focus(); } });
      $("#fb").addEventListener("submit", function (e) {
        e.preventDefault(); if (!okSlug) return; nx.disabled = true; nx.textContent = "Membuat draft...";
        sb.rpc("create_invitation", { p_template: tslug, p_category: kat, p_slug: okSlug }).then(function (r) {
          if (r.error) { nx.textContent = "Selanjutnya"; var m = r.error.message; if (m === "slug_digunakan" || m === "slug_dicadangkan") { okSlug = ""; setS("bad", esc(ERR[m])); } else { nx.disabled = false; toast(errText(r.error), "bad"); } return; }
          try { sessionStorage.removeItem("nm:buat:" + tslug); } catch (e2) { }
          var go = function () { location.href = "/editor?id=" + encodeURIComponent(r.data); }, th = $("#thm");
          if (th && th.value) sb.rpc("set_invitation_theme", { p_invitation: r.data, p_theme: th.value }).then(function (x) { if (x.error || !x.data || !x.data.ok) toast("Undangan dibuat, tetapi tema belum bisa dipasang. Pilih ulang nanti.", "bad"); go(); }, go); else go();
        }, function (er) { nx.disabled = false; nx.textContent = "Selanjutnya"; toast(errText(er), "bad"); });
      });
      drawUrl("", false); if (saved.slug) check(); inp.focus();
    });
  }

  /* ================= 5. EDITOR (berbeda untuk tiap paket) ================= */
  var LAB = { wedding: ["Nama mempelai wanita", "Nama mempelai pria"], engagement: ["Nama calon mempelai wanita", "Nama calon mempelai pria"], birthday: ["Nama yang berulang tahun", ""], graduation: ["Nama wisudawan/wisudawati", ""], aqiqah: ["Nama anak", "Nama orang tua"], seminar: ["Nama acara", "Penyelenggara"], corporate: ["Nama acara", "Perusahaan / penyelenggara"], other: ["Nama acara", "Penyelenggara"] };
  var DEF = { names: { a: "", b: "" }, welcome: "", event: { start: "", end: "", tz: "WIB", venue: "", address: "", maps: "" }, photos: { cover: "", gallery: [] }, avatars: { groom: "", bride: "" }, music: { enabled: true, track: "paulyudin-romantic-wedding-song" }, features: { rsvp: true, guestbook: true, countdown: true, gift: false }, gift: { bank: "", number: "", holder: "" }, dresscode: { enabled: false, title: "", note: "", men: "", women: "", avoid: "", palette: [] } };
  var COMMON_KEYS = ["names", "welcome", "event", "photos", "avatars", "music", "features", "gift", "dresscode"];
  var PKEYS = { essential: ["design2d", "texts", "sections", "couple", "events", "story", "accounts"], signature: ["scene", "camera", "anim", "cinematic", "texts", "couple", "events", "story", "accounts"], luxe: ["scene", "venue", "live"] };
  function merge(a, b) { var o = JSON.parse(JSON.stringify(a)); Object.keys(b || {}).forEach(function (k) { if (b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) && o[k] && typeof o[k] === "object" && !Array.isArray(o[k])) o[k] = merge(o[k], b[k]); else if (b[k] != null) o[k] = b[k]; }); return o; }
  function get(o, p) { return p.split(".").reduce(function (x, k) { return x && x[k]; }, o); }
  function set(o, p, v) { var ks = p.split("."), last = ks.pop(), t = ks.reduce(function (x, k) { return x[k] || (x[k] = {}); }, o); t[last] = v; }
  /* Template 3D/Live tanpa daftar scene di capabilities (mis. Signature adat/Royal, hanya satu tampilan bawaan tema) tetap wajib punya
     scene.preset di server (publish_issues). Nilai "tema" = pakai tampilan bawaan tema; renderer tidak membacanya. Tanpa ini pesanan
     macet di "Scene 3D" dan editor tidak punya kolom untuk memperbaikinya. */
  var SCENE_THEME = "tema";
  function pkgDefaults(pkg, caps) {
    var f = function (a, def) { var i = ids(a); return i.length ? i[0] : def; };
    if (pkg === "essential") return { design2d: { palette: f(caps.palettes, "lavender"), font: f(caps.fonts, "romantic"), accent: "" }, texts: { opening: "", quote: "", closing: "" }, sections: { gallery: true, map: true } };
    if (pkg === "signature") return { scene: { preset: f(caps.scenes, SCENE_THEME), objects: ids(caps.objects).slice(0, 2) }, camera: { path: f(caps.camera, "orbit"), speed: 5 }, anim: { intro: f(caps.intro, "fade"), particles: f(caps.particles, "none"), intensity: 5 }, cinematic: { title: "", subtitle: "", letterbox: true, grade: f(caps.grades, "warm") } };
    if (pkg === "luxe") { var ar = {}; ids(caps.areas).forEach(function (a) { ar[a] = true; }); return { scene: { preset: f(caps.scenes, SCENE_THEME) }, venue: { areas: ar, decorations: ids(caps.decorations).slice(0, 2) }, live: { avatars: ids(caps.avatars), allowSelect: true, greeting: "", avatarLimit: 0, rsvpMax: 2 }, features: { livechat: true, photobooth: true, gallery: true, video: false, games: false } }; }
    return {};
  }
  function fullContent(pkg, caps, saved) {
    var c = merge(merge(DEF, pkgDefaults(pkg, caps || {})), saved || {});
    if ((pkg === "signature" || pkg === "luxe") && c.scene && !c.scene.preset) c.scene.preset = ids((caps || {}).scenes)[0] || SCENE_THEME; /* "" tersimpan lama diperbaiki */
    return c;
  }
  function pickKeys(pkg, c) { var o = {}; COMMON_KEYS.concat(PKEYS[pkg] || []).forEach(function (k) { if (c[k] !== undefined) o[k] = c[k]; }); return o; }
  function extraChecks(pkg, c) {
    if (pkg === "essential") return [["Tema undangan", !!(get(c, "design2d.theme") || get(c, "design2d.palette"))]];
    if (pkg === "signature") return []; /* scene/kamera/animasi tetap bawaan tema 3D: tidak ada isian wajib */
    if (pkg === "luxe") return [["Scene venue", !!get(c, "scene.preset")], ["Area venue", Object.keys(get(c, "venue.areas") || {}).some(function (k) { return c.venue.areas[k]; })], ["Avatar tamu", (get(c, "live.avatars") || []).length > 0]];
    return [];
  }
  function baseChecks(c, date) { return [["Nama acara", !!(c.names.a || "").trim()], ["Tanggal acara", !!date], ["Jam mulai", !!c.event.start], ["Lokasi", !!(c.event.venue || "").trim()], ["Foto sampul", !!c.photos.cover], ["Foto galeri", c.photos.gallery.length > 0]]; }
  var SEC_OF = { "Nama acara": "info", "Nama pasangan": "info", "Tanggal acara": "waktu", "Jam mulai": "waktu", "Nama lokasi": "waktu", "Foto sampul": "foto", "Warna undangan": "design", "Tema undangan": "design", "Scene 3D": "scene", "Gerakan kamera": "kamera", "Scene venue": "venue", "Minimal satu area venue": "venue", "Minimal satu pilihan avatar tamu": "avatar", "Avatar mempelai pria": "mempelai", "Avatar mempelai wanita": "mempelai" };
  function secOf(l) { return /^Galeri/.test(l) ? "foto" : (SEC_OF[l] || "info"); }

  function pageEditor() {
    var id = new URLSearchParams(location.search).get("id");
    if (!id) { view.innerHTML = note("Undangan tidak ditemukan", "Buka undangan dari daftar Undangan Saya.", '<a class="btn" href="/akun#undangan">Undangan Saya</a>'); return; }
    sb.from("invitations").select("id,title,category,template_id,package_type,slug,status,event_date,content,updated_at,moderation,public_url,expires_at,theme_key").eq("id", id).maybeSingle().then(function (r) {
      var inv = r.data;
      if (r.error || !inv) { view.innerHTML = note("Undangan tidak ditemukan", "Undangan ini tidak ada atau bukan milik akun Anda.", '<a class="btn" href="/akun#undangan">Undangan Saya</a>'); return; }
      return Promise.all([loadTemplate(inv.template_id), loadPlans(), loadAvatarOpts(inv.template_id, inv.theme_key), loadThemes2D()]).then(function (z) { startEditor(inv, z[0], z[1], z[2]); });
    }, function () { view.innerHTML = note("Tidak bisa terhubung", "Periksa koneksi internet Anda lalu muat ulang halaman."); });
  }
  function startEditor(inv, tpl, plans, avOpts) {
    var pkg = pkgOk(inv.package_type) || (tpl && pkgOk(tpl.pkg));
    if (!pkg) { view.innerHTML = note("Paket undangan belum ditentukan", "Undangan ini dibuat dengan versi lama. Buat undangan baru melalui Pilih Paket.", '<a class="btn" href="/paket">Pilih Paket</a>'); return; }
    var caps = (tpl && tpl.caps) || {}, cat = CATN[inv.category] ? inv.category : "other", lab = LAB[cat], C0 = fullContent(pkg, caps, inv.content), date = inv.event_date || "";
    var locked = !(inv.status === "draft" || inv.status === "aktif") || inv.moderation === "takedown", pend = inv.status === "menunggu_pembayaran";
    var plan = plans.filter(function (p) { return p.id === pkg; })[0], GMAX = plan ? plan.gallery_limit : PK[pkg].gal;
    var ENG = pkg === "essential" && isEngine(tpl), couple2 = cat === "wedding" || cat === "engagement", S3 = pkg === "signature";
    /* isian tambahan yang dipakai engine 2D (essential) dan film 3D (signature) */
    function edFill(c) {
      var z = { event: { name: "" }, photos: { groom: "", bride: "" }, gift: { address: "" }, texts: { quoteSource: "" }, couple: { order: "pria", groom: { full: "", parents: "", ig: "" }, bride: { full: "", parents: "", ig: "" } }, events: [], story: [], accounts: [] };
      if (ENG) z.design2d = { theme: "" };
      return merge(z, c);
    }
    if (S3) C0 = edFill(C0);
    if (ENG) {
      C0 = edFill(C0);
      C0.design2d.theme = themeId(C0.design2d.theme) || themeId(tpl.themeKey) || themeId(tpl.slug) || T2D.def;
    }
    var dirty = false, busy = false, timer = null, retry = 0, state = "ok", restored = false, BK = "nm:draft:" + inv.id, couple = cat === "wedding" || cat === "engagement";
    try { var bk = JSON.parse(localStorage.getItem(BK) || "null"); if (bk && bk.c && !locked && bk.t > Date.parse(inv.updated_at || 0)) { C0 = fullContent(pkg, caps, bk.c); if (S3) C0 = edFill(C0); date = bk.d || ""; restored = true; } } catch (e) {}
    function bkSave() { try { localStorage.setItem(BK, JSON.stringify({ t: Date.now(), c: content(), d: date })); } catch (e) {} }
    function bkClear() { try { localStorage.removeItem(BK); } catch (e) {} }
    function dis() { return locked ? " disabled" : ""; }
    function T(label, p, o) { o = o || {}; var v = p === "date" ? date : (get(C0, p) || ""); return '<div class="f' + (o.full ? " full" : "") + '"><label for="e-' + p + '">' + esc(label) + '</label><' + (o.ta ? "textarea" : 'input type="' + (o.type || "text") + '"') + ' id="e-' + p + '" data-p="' + p + '"' + (o.max ? ' maxlength="' + o.max + '"' : "") + (o.inputmode ? ' inputmode="' + o.inputmode + '"' : "") + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : "") + dis() + (o.ta ? ">" + esc(v) + "</textarea>" : ' value="' + esc(v) + '">') + (o.help ? "<small>" + esc(o.help) + "</small>" : "") + "</div>"; }
    function SW(p, t, s) { return '<label class="sw"><input type="checkbox" data-p="' + p + '"' + (get(C0, p) ? " checked" : "") + dis() + "><div><b>" + esc(t) + "</b><span>" + esc(s) + "</span></div></label>"; }
    function SEG(label, p, os, o) { o = o || {}; if (!os.length) return ""; return '<div class="f full"><label>' + esc(label) + '</label><div class="seg' + (o.sw ? " swt" : "") + '" role="radiogroup" aria-label="' + esc(label) + '">' + os.map(function (x) { return '<label class="sgi"><input type="radio" name="r-' + p + '" data-p="' + p + '" value="' + esc(x[0]) + '"' + (get(C0, p) === x[0] ? " checked" : "") + dis() + ">" + (o.sw && PCOL[x[0]] ? '<i style="background:' + PCOL[x[0]][0] + '"></i>' : "") + "<span>" + esc(x[1]) + "</span></label>"; }).join("") + "</div>" + (o.help ? "<small>" + esc(o.help) + "</small>" : "") + "</div>"; }
    function CH(label, p, os, help) { if (!os.length) return ""; var cur = get(C0, p) || []; return '<div class="f full"><label>' + esc(label) + '</label><div class="seg chs">' + os.map(function (x) { return '<label class="sgi"><input type="checkbox" data-p="' + p + '" data-v="' + esc(x[0]) + '"' + (cur.indexOf(x[0]) > -1 ? " checked" : "") + dis() + "><span>" + esc(x[1]) + "</span></label>"; }).join("") + "</div>" + (help ? "<small>" + esc(help) + "</small>" : "") + "</div>"; }
    function RNG(label, p, min, max, help) { var v = get(C0, p); return '<div class="f full"><label for="e-' + p + '">' + esc(label) + ' <output id="o-' + p + '">' + esc(v) + '</output></label><input type="range" id="e-' + p + '" data-p="' + p + '" min="' + min + '" max="' + max + '" value="' + esc(v) + '"' + dis() + (help ? "><small>" + esc(help) + "</small>" : ">") + "</div>"; }
    function sec(id, title, sub, body) { return '<section class="card sec acc" id="s-' + id + '" data-s="' + id + '"><h2><button type="button" class="ach" aria-expanded="false" aria-controls="b-' + id + '" data-ac="' + id + '"><span class="asi" aria-hidden="true"></span><span class="att">' + esc(title) + '</span><small class="ast"></small><span class="chev" aria-hidden="true"></span></button></h2><div class="acb" id="b-' + id + '" hidden>' + (sub ? '<p class="sub">' + esc(sub) + "</p>" : "") + body + "</div></section>"; }
    var secs = [], S = function (id, title, sub, body) { secs.push([id, title]); return sec(id, title, sub, body); };
    /* istilah menu mengikuti jenis acara */
    var isCoup = cat === "wedding" || cat === "engagement", isCorp = cat === "seminar" || cat === "corporate", TW = isCorp ? ["Registrasi dan jumlah peserta", "Peserta mengonfirmasi kehadiran dan jumlah orang yang datang.", "Pesan & masukan", "Pesan dan masukan dari peserta.", "Dukungan / donasi digital", "Tampilkan rekening untuk dukungan atau donasi.", "Selamat datang di acara kami..."] : isCoup ? ["RSVP dan jumlah tamu", "Tamu mengonfirmasi kehadiran dan jumlah orang yang datang.", "Buku ucapan", "Ucapan dan doa dari tamu terundang.", "Hadiah digital", "Tampilkan rekening untuk hadiah.", "Tulis sapaan hangat untuk tamu Anda..."] : ["RSVP dan jumlah tamu", "Tamu mengonfirmasi kehadiran dan jumlah orang yang datang.", "Buku ucapan", "Ucapan selamat dari tamu.", "Kado digital", "Tampilkan rekening untuk kado.", "Ajak tamu ikut merayakan bersama Anda..."];
    /* ---------- undangan 2D universal (engine /undangan): bagian & interaksi tambahan ---------- */
    function engPh(lbl, p) { var u = get(C0, p) || "", k = p.replace(/\./g, "-"); return '<div class="f full"><label>' + esc(lbl) + '</label><div class="eph" id="ph-' + k + '">' + engPhInner(p) + "</div>" + (locked ? "" : '<label class="drop sm"><b>Pilih foto</b><input type="file" accept="image/png,image/jpeg,image/webp" data-up="' + p + '"></label>') + '<span class="err" id="er-' + k + '"></span></div>'; }
    function engPhInner(p) { var u = get(C0, p) || ""; return u ? '<img src="' + esc(u) + '" alt="">' + (locked ? "" : '<button type="button" data-rmp="' + p + '" aria-label="Hapus foto">&times;</button>') : "<span>Belum ada foto</span>"; }
    var REP = {
      events: { max: 4, t: "Acara", add: "Tambah acara", f: [["name", "Nama acara", { max: 60, ph: "Mis. Resepsi" }], ["date", "Tanggal", { type: "date" }], ["start", "Jam mulai", { type: "time" }], ["end", "Jam selesai", { type: "time" }], ["venue", "Nama lokasi", { full: 1, max: 120 }], ["address", "Alamat", { ta: 1, full: 1, max: 400 }], ["maps", "Tautan Google Maps", { type: "url", full: 1, max: 500, ph: "https://maps.app.goo.gl/..." }]] },
      story: { max: 8, t: "Cerita", add: "Tambah cerita", f: [["date", "Waktu", { max: 40, ph: "Mis. Agustus 2019" }], ["title", "Judul", { max: 80, ph: "Mis. Pertama Bertemu" }], ["text", "Cerita", { ta: 1, full: 1, max: 600 }], ["photo", "Foto (opsional)", { photo: 1 }]] },
      dresspal: { path: "dresscode.palette", max: 6, t: "Warna", add: "Tambah warna", f: [["name", "Nama warna", { max: 24, ph: "Mis. Sage green" }], ["color", "Warna", { type: "color", def: "#9CAF88" }]] },
      accounts: { max: 4, t: "Rekening", add: "Tambah rekening / e-wallet", f: [["bank", "Bank / e-wallet", { max: 40, ph: "Mis. BCA, GoPay" }], ["number", "Nomor rekening / HP", { max: 40 }], ["holder", "Atas nama", { full: 1, max: 80 }]] }
    };
    if (S3) { REP.story.max = 4; REP.events.max = 1; } /* film 3D: 4 easel cerita dan 2 kartu acara */
    function repList(key) { return get(C0, REP[key].path || key) || []; }
    function repHtml(key) { var R = REP[key], L = repList(key), RP = R.path || key; return L.map(function (it, i) { return '<div class="rep-it"><div class="rep-h"><b>' + R.t + " " + (i + 1) + "</b>" + (locked ? "" : '<button type="button" class="btn o sm" data-del="' + key + '" data-i="' + i + '">Hapus</button>') + '</div><div class="g2f">' + R.f.map(function (f) { var p = RP + "." + i + "." + f[0]; return f[2].photo ? engPh(f[1], p) : T(f[1], p, f[2]); }).join("") + "</div></div>"; }).join("") + (locked || L.length >= R.max ? "" : '<button type="button" class="btn o sm rep-add" data-add="' + key + '">+ ' + R.add + "</button>"); }
    function rep(key) { return '<div class="rep" id="rep-' + key + '">' + repHtml(key) + "</div>"; }
    function engCouple(noPh) {
      return '<div class="g2f">' + '<div class="f full"><label for="e-couple.order">Urutan nama di undangan</label><select id="e-couple.order" data-p="couple.order"' + dis() + ">" + [["pria", "Mempelai pria lebih dulu"], ["wanita", "Mempelai wanita lebih dulu"]].map(function (o) { return '<option value="' + o[0] + '"' + (C0.couple.order === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div></div>" +
        ["groom", "bride"].map(function (k) { var L = k === "groom" ? "pria" : "wanita"; return '<h3 class="sub-h">Mempelai ' + L + '</h3><div class="g2f">' + T("Nama lengkap & gelar", "couple." + k + ".full", { full: 1, max: 120 }) + T("Keterangan orang tua", "couple." + k + ".parents", { ta: 1, full: 1, max: 200, ph: "Putra/putri ... dari Bapak ... & Ibu ..." }) + T("Instagram (opsional)", "couple." + k + ".ig", { max: 40, ph: "@username" }) + (noPh ? "" : engPh("Foto mempelai " + L, "photos." + k)) + "</div>"; }).join("");
    }
    function engThemes() {
      var list = T2D.list.filter(function (t) { return !t.categories || t.categories.indexOf(cat) > -1; }), cur = C0.design2d.theme;
      if (!list.some(function (t) { return t.id === cur; }) && T2D.ids[cur]) list.unshift(T2D.ids[cur]);
      return '<div class="f full"><div class="ethm" role="radiogroup" aria-label="Tema undangan">' + list.map(function (t) { return '<label class="ethm-o"><input type="radio" name="r-design2d.theme" data-p="design2d.theme" value="' + esc(t.id) + '"' + (cur === t.id ? " checked" : "") + dis() + '><span><img src="' + esc(themeThumb(t)) + '" alt="" loading="lazy"><b>' + esc(t.name) + '</b><a href="/undangan?demo=1&amp;theme=' + encodeURIComponent(t.id) + '" target="_blank" rel="noopener">Lihat demo</a></span></label>'; }).join("") + "</div><small>Tema mengatur warna, huruf, ornamen, ilustrasi, dan animasi. Isi undangan tidak berubah saat tema diganti.</small></div>";
    }
    function engGuests() { return '<div class="f"><label for="g-names">Nama tamu <small>(satu nama per baris)</small></label><textarea id="g-names" rows="4" placeholder="Bapak Hendra Wijaya&#10;Keluarga Ibu Sari"></textarea></div><div class="acts"><button type="button" class="btn o sm" id="g-make">Buat link tamu</button></div><ul class="glinks" id="g-out"></ul><h3 class="sub-h">Konfirmasi kehadiran</h3><div id="g-rsvp" class="fine">Memuat...</div><h3 class="sub-h">Ucapan tamu</h3><div id="g-wish" class="fine">Memuat...</div>'; }
    function engBind() {
      view.addEventListener("click", function (e) {
        var a = e.target.closest("[data-add]"), dl = e.target.closest("[data-del]"), rp = e.target.closest("[data-rmp]");
        if (a) { var k = a.dataset.add, blank = {}; REP[k].f.forEach(function (f) { blank[f[0]] = f[2].def || ""; }); repList(k).push(blank); $("#rep-" + k).innerHTML = repHtml(k); save(false); var it = $$("#rep-" + k + " .rep-it"); if (it.length) { var inp = it[it.length - 1].querySelector("input,textarea"); if (inp) inp.focus(); } }
        if (dl) { var k2 = dl.dataset.del; repList(k2).splice(Number(dl.dataset.i), 1); $("#rep-" + k2).innerHTML = repHtml(k2); save(false); }
        if (rp) { var p = rp.dataset.rmp, old = get(C0, p); set(C0, p, ""); refreshPh(p); save(true); var sp = old && old.split("/invitation-media/")[1]; if (sp) sb.storage.from("invitation-media").remove([sp]); }
      });
      view.addEventListener("change", function (e) {
        var el = e.target.closest("[data-up]"); if (!el || !el.files || !el.files[0]) return;
        var p = el.dataset.up, er = $("#er-" + p.replace(/\./g, "-")); er.textContent = "Mengunggah...";
        upload(el.files[0]).then(function (u) { set(C0, p, u); refreshPh(p); save(true); }, function (m) { er.textContent = typeof m === "string" ? m : "Gagal mengunggah."; });
        el.value = "";
      });
      function refreshPh(p) { var k = p.replace(/\./g, "-"), box = $("#ph-" + k), er = $("#er-" + k); if (er) er.textContent = ""; if (box) box.innerHTML = engPhInner(p); }
      var base = (inv.public_url || (location.origin + "/" + (inv.slug || ""))).replace(/\/$/, "");
      $("#g-make").addEventListener("click", function () {
        var names = $("#g-names").value.split("\n").map(function (x) { return x.trim().slice(0, 60); }).filter(Boolean).slice(0, 300);
        $("#g-out").innerHTML = names.length ? names.map(function (n) {
          var url = base + "?to=" + encodeURIComponent(n).replace(/%20/g, "+"), msg = "Kepada Yth. " + n + ",\n\nTanpa mengurangi rasa hormat, kami mengundang Bapak/Ibu/Saudara/i untuk hadir di acara kami.\n\nInfo lengkap acara:\n" + url + "\n\nMerupakan suatu kebahagiaan bagi kami apabila Anda berkenan hadir. Terima kasih.";
          return "<li><div><b>" + esc(n) + "</b><code>" + esc(url.replace(/^https?:\/\//, "")) + '</code></div><div class="acts"><button type="button" class="btn o sm" data-cp="' + esc(url) + '">Salin link</button><a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(msg) + '">Kirim WhatsApp</a></div></li>';
        }).join("") : '<li class="fine">Tulis minimal satu nama tamu.</li>';
      });
      $("#g-out").addEventListener("click", function (e) { var b = e.target.closest("[data-cp]"); if (b) copyText(b.dataset.cp, b); });
      var NOTDB = "<span>Fitur ini aktif setelah <code>backend/essential-schema.sql</code> dijalankan di Supabase.</span>";
      /* RSVP: pemilik bisa membuat kode edit baru (kode lama otomatis tidak berlaku) atau menghapus RSVP.
         Kode hanya ditampilkan sekali di sini; database menyimpan hash-nya. */
      function loadRsvp() {
        sb.from("rsvps").select("id,guest_name,attendance,pax,note,updated_at,code_set_at").eq("invitation_id", inv.id).order("updated_at", { ascending: false }).limit(1000).then(function (r) {
          var box = $("#g-rsvp"); if (r.error) { box.innerHTML = NOTDB; return; }
          var L = r.data || [], c = { hadir: 0, tidak: 0, ragu: 0 }, pax = 0; L.forEach(function (x) { c[x.attendance]++; if (x.attendance === "hadir") pax += x.pax; });
          box.innerHTML = L.length ? '<div class="gstat"><div><b>' + c.hadir + "</b><span>Hadir (" + pax + " orang)</span></div><div><b>" + c.ragu + "</b><span>Masih ragu</span></div><div><b>" + c.tidak + '</b><span>Tidak hadir</span></div></div><p class="fine">Tamu yang kehilangan kode edit: pastikan identitasnya lebih dulu (mis. lewat WhatsApp), lalu buat kode baru dan kirimkan langsung kepadanya.</p><ul class="glist">' + L.slice(0, 200).map(function (x) {
            return "<li><b>" + esc(x.guest_name) + '</b><span class="tag">' + esc({ hadir: "Hadir " + x.pax + " org", tidak: "Tidak hadir", ragu: "Ragu" }[x.attendance]) + "</span>" + (x.note ? "<small>" + esc(x.note) + "</small>" : "") +
              '<span class="acts"><button type="button" class="btn o sm" data-rc="' + esc(x.id) + '">' + (x.code_set_at ? "Buat kode baru" : "Buat kode edit") + '</button><button type="button" class="btn o sm" data-rd="' + esc(x.id) + '">Hapus</button></span><span class="rcode-out" data-ro="' + esc(x.id) + '"></span></li>';
          }).join("") + "</ul>" : "Belum ada konfirmasi kehadiran.";
        });
      }
      $("#g-rsvp").addEventListener("click", function (e) {
        var b = e.target.closest("[data-rc],[data-rd],[data-rcp]"); if (!b) return;
        if (b.dataset.rcp) { copyText(b.dataset.rcp, b); return; }
        if (b.dataset.rd) {
          if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Yakin hapus?"; setTimeout(function () { if (b.isConnected) { b.dataset.sure = ""; b.textContent = "Hapus"; } }, 4000); return; }
          b.disabled = true; sb.rpc("owner_rsvp_delete", { p_id: b.dataset.rd }).then(function (r) { if (r.error) { b.disabled = false; toast("Gagal menghapus RSVP.", "bad"); return; } toast("RSVP dihapus."); loadRsvp(); });
          return;
        }
        b.disabled = true;
        sb.rpc("owner_rsvp_reset_code", { p_id: b.dataset.rc }).then(function (r) {
          b.disabled = false;
          if (r.error || !r.data || !r.data.code) { toast("Gagal membuat kode edit.", "bad"); return; }
          var out = $('[data-ro="' + b.dataset.rc + '"]', $("#g-rsvp")), code = r.data.code;
          if (out) out.innerHTML = '<small>Kode edit baru (kode lama tidak berlaku lagi): <code>' + esc(code) + '</code></small> <button type="button" class="btn o sm" data-rcp="' + esc(code) + '">Salin</button>';
          b.textContent = "Buat kode baru";
        });
      });
      loadRsvp();
      function loadWishes() {
        sb.from("wishes").select("id,guest_name,message,hidden,created_at").eq("invitation_id", inv.id).order("created_at", { ascending: false }).limit(300).then(function (r) {
          var box = $("#g-wish"); if (r.error) { box.innerHTML = NOTDB; return; }
          var L = r.data || [];
          box.innerHTML = L.length ? '<ul class="glist">' + L.map(function (x) { return '<li class="' + (x.hidden ? "hid" : "") + '"><b>' + esc(x.guest_name) + "</b><small>" + esc(x.message) + '</small><button type="button" class="btn o sm" data-wh="' + x.id + '" data-v="' + (!x.hidden) + '">' + (x.hidden ? "Tampilkan" : "Sembunyikan") + "</button></li>"; }).join("") + "</ul>" : "Belum ada ucapan.";
        });
      }
      $("#g-wish").addEventListener("click", function (e) { var b = e.target.closest("[data-wh]"); if (!b) return; b.disabled = true; sb.rpc("set_wish_hidden", { p_id: b.dataset.wh, p_hidden: b.dataset.v === "true" }).then(function (r) { if (r.error) { b.disabled = false; toast("Gagal mengubah ucapan.", "bad"); return; } loadWishes(); }); });
      loadWishes();
    }
    var html = "";
    html += S("info", "Informasi Acara", "Nama acara dan sapaan yang tampil di undangan.", '<div class="g2f">' + T(lab[0], "names.a", { max: 80 }) + (lab[1] ? T(lab[1], "names.b", { max: 80 }) : "") + T("Kata sambutan", "welcome", { ta: 1, full: 1, max: 1000, ph: TW[6] }) + "</div>");
    function avSide(side, label) {
      var list = (avOpts || []).filter(function (o) { return o.side === side; }), cur = (C0.avatars || {})[side] || "";
      return '<div class="f full"><label>' + esc(label) + '</label>' + (list.length ? '<div class="avg" role="radiogroup" aria-label="' + esc(label) + '">' + list.map(function (o) {
        return '<label class="avc"><input type="radio" name="r-avatars.' + side + '" data-p="avatars.' + side + '" value="' + esc(o.slot) + '"' + (cur === o.slot ? " checked" : "") + dis() + ">" + avThumb(o) + "<span>" + esc(o.name || o.slot) + "</span></label>";
      }).join("") + "</div>" : '<p class="avn">Belum ada pilihan ' + esc(label.toLowerCase()) + " untuk tema ini.</p>") + "</div>";
    }
    var avSub = avOpts === null ? "Pilihan avatar tidak dapat dimuat sekarang. Muat ulang halaman." : "Pilih karakter yang mewakili mempelai. Pilihan mengikuti tema " + (inv.theme_key ? "yang Anda pilih" : "template ini") + ".";
    if (ENG) {
      if (couple2) html += S("mempelai", "Mempelai", "Profil lengkap yang tampil di bagian Mempelai.", engCouple());
      else html += S("mempelai", "Profil", "Nama lengkap, keterangan, dan foto yang tampil di bagian Profil.", '<div class="g2f">' + T("Nama lengkap", "couple.bride.full", { full: 1, max: 120 }) + T("Keterangan", "couple.bride.parents", { ta: 1, full: 1, max: 200, ph: cat === "birthday" ? "Mis. Putri kecil Bapak ... & Ibu ..." : "Keterangan singkat" }) + T("Instagram (opsional)", "couple.bride.ig", { max: 40, ph: "@username" }) + '<div class="f full"><label for="e-couple.bride.sex">Ilustrasi profil</label><select id="e-couple.bride.sex" data-p="couple.bride.sex"' + dis() + ">" + [["f", "Perempuan"], ["m", "Laki-laki"]].map(function (o) { return '<option value="' + o[0] + '"' + ((get(C0, "couple.bride.sex") || "f") === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + '</select><small>Tampil bila foto belum diunggah, pada tema yang punya ilustrasi tokoh.</small></div>' + engPh("Foto", "photos.bride") + "</div>");
    }
    else if (S3 && couple2) html += S("mempelai", "Mempelai", "Nama lengkap, keterangan orang tua, dan Instagram yang tampil di film 3D." + ((avOpts || []).length ? " Pilih juga karakter avatar mempelai." : ""), engCouple(true) + ((avOpts || []).length ? '<div class="g2f">' + avSide("groom", "Avatar mempelai pria") + avSide("bride", "Avatar mempelai wanita") + "</div>" : ""));
    else html += S("mempelai", "Mempelai", avSub, '<div class="g2f">' + avSide("groom", "Avatar mempelai pria") + avSide("bride", "Avatar mempelai wanita") + "</div>");
    html += S("waktu", ENG || S3 ? "Acara" : "Waktu & Lokasi", "", '<div class="g2f">' + (ENG || S3 ? T("Nama acara utama", "event.name", { full: 1, max: 60, ph: "Mis. Akad Nikah" }) : "") + T("Tanggal acara", "date", { type: "date" }) + '<div class="f"><label for="e-event.tz">Zona waktu</label><select id="e-event.tz" data-p="event.tz"' + dis() + ">" + ["WIB", "WITA", "WIT"].map(function (z) { return '<option value="' + z + '"' + (C0.event.tz === z ? " selected" : "") + ">" + z + "</option>"; }).join("") + "</select></div>" + T("Jam mulai", "event.start", { type: "time" }) + T("Jam selesai", "event.end", { type: "time" }) + T("Nama lokasi", "event.venue", { full: 1, max: 120, ph: "Mis. Gedung Serbaguna Kenanga" }) + T("Alamat lengkap", "event.address", { ta: 1, full: 1, max: 400 }) + T("Tautan Google Maps", "event.maps", { type: "url", full: 1, max: 500, ph: "https://maps.google.com/..." }) + "</div>" +
      (ENG || S3 ? '<h3 class="sub-h">Acara lainnya</h3><p class="sub">' + (S3 ? 'Satu acara tambahan, mis. resepsi. Tanggal kosong berarti sama dengan acara utama. Film 3D menampilkan dua acara.' : 'Mis. resepsi atau ngunduh mantu. Tanggal kosong berarti sama dengan acara utama.') + '</p>' + rep("events") : ""));
    html += S("foto", "Galeri", "Foto sampul dan galeri. Format PNG, JPG, atau WebP, maks. 15 MB per foto; dikecilkan otomatis (sisi terpanjang 1600 px, hasil maks. 3 MB).", '<div class="f"><label>Foto sampul</label><div class="cover" id="cv">' + (C0.photos.cover ? '<img src="' + esc(C0.photos.cover) + '" alt="Foto sampul">' : "Belum ada foto sampul") + "</div>" + (locked ? "" : '<label class="drop"><b>Pilih foto sampul</b><span>atau seret ke sini</span><input type="file" accept="image/png,image/jpeg,image/webp" id="up-c"></label>') + '<span class="err" id="er-c"></span></div><div class="f"><label>Galeri foto <small>(maks. ' + GMAX + ' foto untuk paket ' + PK[pkg].name + ')</small></label><div class="ph" id="gl"></div>' + (locked ? "" : '<label class="drop"><b>Tambah foto galeri</b><span>Bisa pilih beberapa sekaligus</span><input type="file" accept="image/png,image/jpeg,image/webp" id="up-g" multiple></label>') + '<span class="err" id="er-g"></span></div>');
    function giftBlock() { return SW("features.gift", TW[4], TW[5]) + '<div class="g2f" id="giftf"' + (C0.features.gift ? "" : " hidden") + ">" + T("Nama bank / e-wallet", "gift.bank", { max: 40 }) + T("Nomor rekening", "gift.number", { max: 40, inputmode: "numeric" }) + T("Atas nama", "gift.holder", { full: 1, max: 80 }) + (pkg === "luxe" ? T("Alamat kirim kado (opsional)", "gift.address", { ta: 1, full: 1, max: 300 }) : "") + "</div>"; }
    function rsvpSel() { var v = Number(get(C0, "live.rsvpMax")) || 2, o = ""; for (var i = 1; i <= 10; i++) o += '<option value="' + i + '"' + (i === v ? " selected" : "") + ">" + i + " orang</option>"; return '<div class="f full"><label for="e-live.rsvpMax">Maksimal jumlah tamu per undangan</label><select id="e-live.rsvpMax" data-p="live.rsvpMax" data-num="1"' + dis() + ">" + o + "</select></div>"; }
    function limitSel() { var n = ids(caps.avatars).length, v = Number(get(C0, "live.avatarLimit")) || 0, o = '<option value="0"' + (v === 0 ? " selected" : "") + ">Tampilkan semua yang dipilih</option>"; for (var i = 1; i < n; i++) o += '<option value="' + i + '"' + (i === v ? " selected" : "") + ">Maksimal " + i + " pilihan</option>"; return '<div class="f full"><label for="e-live.avatarLimit">Jumlah pilihan avatar yang ditawarkan ke tamu</label><select id="e-live.avatarLimit" data-p="live.avatarLimit" data-num="1"' + dis() + ">" + o + "</select></div>"; }
    function guestAv(caps) {
      var list = opts(caps.avatars), cur = get(C0, "live.avatars") || [], by = {}; (avOpts || []).forEach(function (o) { by[o.slot] = o; });
      function card(x) { var o = by[x[0]]; return '<label class="avc"><input type="checkbox" data-p="live.avatars" data-v="' + esc(x[0]) + '"' + (cur.indexOf(x[0]) > -1 ? " checked" : "") + dis() + ">" + (o ? avThumb(o) : '<span class="av3d" aria-hidden="true">3D</span>') + "<span>" + esc(x[1]) + "</span></label>"; }
      var g = { groom: [], bride: [], other: [] }; list.forEach(function (x) { var o = by[x[0]]; g[o && g[o.side] ? o.side : "other"].push(x); });
      function grp(t, a) { return a.length ? '<div class="f full"><label>' + t + '</label><div class="avg" role="group" aria-label="' + t + '">' + a.map(card).join("") + "</div></div>" : ""; }
      if (!list.length) return '<p class="avn">Belum ada pilihan avatar untuk template ini.</p>';
      return '<div class="avsel"><div class="avl">' + (g.groom.length || g.bride.length ? grp("Avatar pria", g.groom) + grp("Avatar wanita", g.bride) + grp("Avatar lainnya", g.other) : grp("Pilihan avatar untuk tamu", g.other)) + '<p class="avcnt" id="avcnt"></p></div><div class="avpv" id="avpv" aria-live="polite"><small>Pratinjau avatar</small><div class="avpi" id="avpi">Arahkan atau pilih avatar untuk melihat pratinjau.</div></div></div>';
    }
    var comp = SW("features.countdown", "Hitung mundur", "Menampilkan sisa waktu menuju acara.") + SW("features.rsvp", "RSVP", "Tamu mengonfirmasi kehadiran dari link pribadinya.") + SW("features.guestbook", "Buku ucapan", "Ucapan dan doa dari tamu terundang.") + giftBlock();
    var music = SW("music.enabled", "Putar musik latar", "Tamu dapat mematikannya kapan saja.") + '<div class="f"><label for="e-music.track">Pilihan lagu</label><select id="e-music.track" data-p="music.track"' + dis() + '><optgroup label="Pernikahan"><option value="paulyudin-romantic-wedding-song">Romantic Wedding Song - Paulyudin (bawaan)</option><option value="andriig-wedding-music">Wedding Music - Andriig</option><option value="leberch-love-song">Love Song - Leberch</option><option value="strainsofpoise-bollymoon-light">Bollymoon Light - StrainsOfPoise</option></optgroup><optgroup label="Ulang tahun"><option value="ejah-happy-birthday-1">Happy Birthday 1 - Ejah Music</option><option value="ejah-happy-birthday-2">Happy Birthday 2 - Ejah Music</option><option value="ejah-happy-birthday-3">Happy Birthday 3 - Ejah Music</option><option value="leberch-happy-birthday">Happy Birthday - Leberch</option><option value="nastelbom-happy-birthday-1">Happy Birthday 1 - Nastelbom</option><option value="nastelbom-happy-birthday-2">Happy Birthday 2 - Nastelbom</option><option value="atlasaudio-birthday">Birthday - Atlas Audio</option></optgroup></select></div>';
    if (ENG) {
      html += S("design", "Tema Undangan", "Pilih tampilan undangan. Anda bisa menggantinya kapan saja.", engThemes());
      html += S("teks", "Teks Undangan", "Kutipan dan penutup. Kosongkan untuk memakai teks bawaan tema.", '<div class="g2f">' + T("Kutipan / ayat", "texts.quote", { ta: 1, full: 1, max: 500 }) + T("Sumber kutipan", "texts.quoteSource", { max: 80, ph: "Mis. QS. Ar-Rum: 21" }) + T("Kalimat penutup", "texts.closing", { ta: 1, full: 1, max: 600, ph: "Merupakan suatu kehormatan dan kebahagiaan bagi kami..." }) + "</div>");
      html += S("kisah", couple2 ? "Love Story" : "Cerita & Momen", (couple2 ? "Perjalanan cinta" : "Momen berharga") + " yang tampil sebagai timeline. Bagian ini disembunyikan bila kosong.", rep("story"));
      html += S("musik", "Musik", "Musik latar yang diputar setelah tamu membuka undangan.", music);
      html += S("fitur", "Komponen Undangan", "", comp + SW("sections.gallery", "Bagian galeri", "Tampilkan galeri foto di undangan.") + SW("sections.map", "Tombol peta lokasi", "Tampilkan alamat dan tombol Google Maps di kartu acara."));
      html += S("hadiah", "Hadiah Digital", "Rekening tambahan dan alamat kirim kado. Aktifkan juga Hadiah digital di Komponen Undangan.", rep("accounts") + '<div class="g2f">' + T("Alamat kirim kado (opsional)", "gift.address", { ta: 1, full: 1, max: 300 }) + "</div>");
      html += S("tamu", "Tamu & Ucapan", "Buat link pribadi untuk setiap tamu, lalu pantau RSVP dan ucapan yang masuk.", engGuests());
    } else if (pkg === "essential") {
      html += S("design", "Warna & Tipografi", "Tampilan undangan 2D Anda.", '<div class="g2f">' + SEG("Palet warna", "design2d.palette", opts(caps.palettes).map(function (x) { return [x[0], (PCOL[x[0]] || [0, 0, x[1]])[2]]; }), { sw: 1 }) + SEG("Gaya huruf", "design2d.font", opts(caps.fonts).map(function (x) { return [x[0], (FONTS[x[0]] || [0, x[1]])[1]]; })) + '<div class="f"><label for="e-design2d.accent">Warna aksen khusus <small>(opsional)</small></label><div class="colr"><input type="color" id="e-design2d.accent" data-p="design2d.accent" value="' + esc(/^#[0-9a-f]{6}$/i.test(C0.design2d.accent) ? C0.design2d.accent : (PCOL[C0.design2d.palette] || PCOL.lavender)[0]) + '"' + dis() + '><button type="button" class="btn o sm" id="acc-x"' + dis() + ">Pakai warna palet</button></div></div></div>");
      html += S("teks", "Teks Undangan", "Kalimat pembuka, kutipan, dan penutup.", '<div class="g2f">' + T("Kalimat pembuka", "texts.opening", { full: 1, max: 200, ph: "Dengan penuh syukur, kami mengundang Anda..." }) + T("Kutipan / ayat", "texts.quote", { ta: 1, full: 1, max: 500 }) + T("Kalimat penutup", "texts.closing", { ta: 1, full: 1, max: 300, ph: "Terima kasih atas doa dan kehadiran Anda." }) + "</div>");
      html += S("musik", "Musik", "Musik latar yang diputar saat tamu membuka undangan.", music);
      html += S("fitur", "Interaksi", "", comp + SW("sections.gallery", "Bagian galeri", "Tampilkan galeri foto di undangan.") + SW("sections.map", "Bagian lokasi & peta", "Tampilkan kartu lokasi dengan tombol peta."));
    } else if (pkg === "signature") {
      html += S("teks", "Teks Undangan", "Kalimat pembuka, kutipan, dan penutup yang tampil di film 3D. Kosongkan untuk memakai teks bawaan tema.", '<div class="g2f">' + T("Kalimat pembuka", "texts.opening", { ta: 1, full: 1, max: 300, ph: "Bersama keluarga, kami mengundang Anda untuk hadir..." }) + T("Kutipan / ayat", "texts.quote", { ta: 1, full: 1, max: 500 }) + T("Sumber kutipan", "texts.quoteSource", { max: 80, ph: "Mis. QS. Ar-Rum: 21" }) + T("Kalimat penutup", "texts.closing", { ta: 1, full: 1, max: 600, ph: "Terima kasih atas doa dan kehadiran Anda." }) + "</div>");
      html += S("kisah", couple2 ? "Love Story" : "Cerita & Momen", "Maksimal 4 bab; setiap bab tampil pada satu easel di film 3D. Bab yang kosong memakai judul bawaan tanpa teks.", rep("story"));
      html += S("kamera", "Kecepatan Film", "Seberapa lama setiap adegan ditahan sebelum film berpindah otomatis.", RNG("Kecepatan film", "camera.speed", 1, 10, "1 = sangat pelan, 10 = cepat."));
      html += S("musik", "Musik", "Musik latar yang diputar saat film dimulai.", music);
      html += S("fitur", "Komponen Undangan", "", comp);
      html += S("hadiah", "Hadiah Digital", "Rekening tambahan dan alamat kirim kado. Aktifkan juga Hadiah digital di Komponen Undangan.", rep("accounts") + '<div class="g2f">' + T("Alamat kirim kado (opsional)", "gift.address", { ta: 1, full: 1, max: 300 }) + "</div>");
      html += S("tamu", "Tamu & Ucapan", "Buat link pribadi untuk setiap tamu, lalu pantau RSVP dan ucapan yang masuk.", engGuests());
    } else {
      html += S("venue", "Virtual Venue", "Tampilan venue 3D dan area yang dapat dikunjungi tamu.", '<div class="g2f">' + SEG("Scene venue", "scene.preset", opts(caps.scenes)) + '<div class="f full"><label>Area venue</label>' + ids(caps.areas).map(function (a) { var nm = opts(caps.areas).filter(function (x) { return x[0] === a; })[0][1]; return SW("venue.areas." + a, nm, { resepsi: "Area utama tempat tamu berkumpul dan menyapa.", kuliner: "Area makanan dan minuman virtual.", photobooth: "Tamu berfoto bersama avatar mereka.", galeri: "Foto-foto Anda ditampilkan di venue." }[a] || "Area yang dapat dikunjungi tamu."); }).join("") + "</div>" + CH("Dekorasi", "venue.decorations", opts(caps.decorations), "Dekorasi yang dipasang di venue.") + "</div>");
      html += S("avatar", "Avatar & Karakter", "Karakter yang dapat dipakai tamu di venue.", guestAv(caps) + '<div class="g2f"><div class="f full">' + SW("live.allowSelect", "Tamu boleh memilih karakter", "Jika dimatikan, tamu memakai avatar pertama yang Anda aktifkan.") + "</div>" + limitSel() + T("Pesan sambutan", "live.greeting", { ta: 1, full: 1, max: 160, ph: "Selamat datang di hari bahagia kami!", help: "Disampaikan avatar mempelai saat tamu masuk venue (maks. 160 karakter)." }) + "</div>");
      html += S("interaktif", "Interaksi", "Cara tamu berinteraksi di venue.", SW("features.countdown", "Hitung mundur", "Menampilkan sisa waktu menuju acara.") + SW("features.rsvp", TW[0], TW[1]) + '<div class="g2f" id="rsvpf"' + (C0.features.rsvp ? "" : " hidden") + ">" + rsvpSel() + "</div>" + SW("features.guestbook", TW[2], TW[3]) + SW("features.livechat", "Live chat", "Tamu mengobrol langsung di venue saat acara berlangsung.") + SW("features.photobooth", "Photo booth", "Tamu berfoto bersama avatarnya.") + SW("features.gallery", "Galeri foto", "Foto Anda ditampilkan di venue.") + SW("features.video", "Video ucapan", "Tamu dapat menonton video ucapan dari Anda.") + '<div class="g2f" id="videof"' + (C0.features.video ? "" : " hidden") + ">" + T("Tautan video (YouTube atau file .mp4/.webm)", "live.videoUrl", { full: 1, max: 300, type: "url" }) + "</div>" + SW("features.games", "Mini games", "Permainan singkat untuk tamu di venue.") + giftBlock());
      html += S("musik", "Musik", "Musik latar venue.", music);
    }
    if (pkg !== "signature") html += S("dresscode", "Dress Code", "Pakaian yang Anda sarankan untuk tamu. Tampil sebagai bagian atau menu Dress Code di undangan.",
      SW("dresscode.enabled", "Tampilkan Dress Code", "Matikan bila tidak ingin menampilkan menu ini.") + '<div class="g2f">' + T("Tema dress code", "dresscode.title", { full: 1, max: 60, ph: "Mis. Earth tone & pastel" }) +
      T("Keterangan", "dresscode.note", { ta: 1, full: 1, max: 300, ph: "Mis. Mohon hadir dengan busana sopan sesuai tema." }) + T("Tamu laki-laki", "dresscode.men", { ta: 1, full: 1, max: 200, ph: "Mis. Kemeja batik atau kemeja lengan panjang, celana bahan." }) +
      T("Tamu perempuan", "dresscode.women", { ta: 1, full: 1, max: 200, ph: "Mis. Kebaya atau dress midi warna lembut." }) + T("Mohon dihindari", "dresscode.avoid", { ta: 1, full: 1, max: 200, ph: "Mis. Warna putih dan hitam pekat." }) + "</div>" +
      '<h3 class="sub-h">Palet warna</h3><p class="sub">Sampai 6 warna yang disarankan.</p>' + rep("dresspal"));
    view.innerHTML = '<div class="fw">' + steps(4, pkg) + '<div class="hd"><h1 id="ttl">' + esc(inv.title) + "</h1><p>Isi dan sesuaikan undangan " + esc(PK[pkg].kind) + ' Anda. Perubahan tersimpan otomatis, jadi Anda bisa keluar dan melanjutkan kapan saja.</p></div>' + banner(inv, locked) + '<div class="vsum" id="vsum" role="alert" hidden></div>' +
      '<div class="ed"><nav aria-label="Bagian editor">' + secs.map(function (s) { return '<a href="#s-' + s[0] + '" data-nv="' + s[0] + '"><span class="asi" aria-hidden="true"></span><span class="nt">' + esc(s[1]) + "</span><small></small></a>"; }).join("") + '</nav><div class="edcol">' + html + "</div>" +
      '<button type="button" class="btn lpb" id="lp-o">Preview</button><aside class="ped"><div class="card lpc" id="lpc"><div class="lph"><b>Preview langsung</b><span class="lpm"><label><input type="radio" name="lpd" value="m" checked>HP</label><label><input type="radio" name="lpd" value="d">Desktop</label></span><button type="button" class="lpx" id="lp-x" aria-label="Tutup preview">&times;</button></div><div class="lpv" id="lpv"><div class="lpi" id="lpi"></div></div><small class="lpn" id="lpn"></small></div><div class="card"><div class="save" id="sv" role="status" aria-live="polite"><i></i><span id="svt">Tersimpan</span></div><div class="f" style="margin-top:14px"><b style="font-size:14px">Kelengkapan <span id="pc">0</span>%</b><div class="bar2"><i id="pb" style="width:0"></i></div><ul class="chk" id="ck"></ul></div></div>' +
      '<div class="card"><div class="f" style="margin-top:0"><small>Paket &amp; template</small><b>' + PK[pkg].name + " &middot; " + esc(tpl ? tpl.name : inv.template_id) + '</b><small>Link undangan</small><b style="word-break:break-all">nusamora.com/' + esc(inv.slug || "") + "</b><small>Kategori: " + esc(CATN[cat]) + " &middot; Status: " + esc(inv.status) + '</small></div><div class="acts" style="margin-top:14px;flex-direction:column"><button class="btn" type="button" id="pv-b"' + (inv.moderation === "takedown" ? " disabled" : "") + ">" + (pend ? "Lanjutkan pembayaran" : inv.status === "aktif" ? "Lihat preview" : "Lanjut ke Preview") + '</button><button class="btn o" type="button" id="sv-b"' + dis() + '>Simpan sekarang</button><a class="btn o" href="/akun#undangan">Simpan &amp; ke dashboard</a></div></div></aside></div></div>';

    function content() { return pickKeys(pkg, C0); }
    function title() { var a = (C0.names.a || "").trim(), b = (C0.names.b || "").trim(); return a && b && (cat === "wedding" || cat === "engagement") ? a + " & " + b : a || inv.title; }
    function setSv(s, t) { state = s; var el = $("#sv"); el.className = "save " + (s === "ok" ? "" : s); $("#svt").textContent = t; }
    function avChecks() { var o = avOpts || [], a = C0.avatars || {}, r = []; if (o.some(function (v) { return v.side === "groom"; })) r.push(["Avatar mempelai pria", !!a.groom]); if (o.some(function (v) { return v.side === "bride"; })) r.push(["Avatar mempelai wanita", !!a.bride]); return r; }
    function progress() { paintSecs(); avCount(); lp(); var ck = baseChecks(C0, date).concat(extraChecks(pkg, C0)).concat(avChecks()), n = ck.filter(function (x) { return x[1]; }).length, p = Math.round(n / ck.length * 100); $("#pc").textContent = p; $("#pb").style.width = p + "%"; $("#ck").innerHTML = ck.map(function (x) { return '<li class="' + (x[1] ? "y" : "") + '">' + esc(x[0]) + "</li>"; }).join(""); }
    function gallery() { $("#gl").innerHTML = C0.photos.gallery.map(function (u, i) { return '<div class="it"><img src="' + esc(u) + '" alt="Foto galeri ' + (i + 1) + '" loading="lazy">' + (locked ? "" : '<button type="button" data-rm="' + i + '" aria-label="Hapus foto ' + (i + 1) + '">&times;</button>') + "</div>"; }).join(""); progress(); }
    function save(now) { if (locked) return; bkSave(); lp(); clearTimeout(timer); dirty = true; setSv("dirty", "Perubahan belum disimpan..."); timer = setTimeout(run, now ? 0 : 1200); }
    function run() {
      if (busy) { timer = setTimeout(run, 400); return; } if (!dirty) return; busy = true; dirty = false; setSv("busy", "Menyimpan...");
      sb.rpc("save_invitation", { p_id: inv.id, p_title: title(), p_event_date: date || null, p_content: content() }).then(function (r) {
        busy = false;
        if (r.error) { dirty = true; if (r.error.message && ERR[r.error.message]) { setSv("err", errText(r.error)); return; } retry++; setSv("err", "Gagal menyimpan. " + (retry < 4 ? "Mencoba lagi..." : "Periksa koneksi lalu tekan Simpan sekarang.")); if (retry < 4) timer = setTimeout(run, 2500 * retry); return; }
        retry = 0; if (!dirty) bkClear(); $("#ttl").textContent = title(); var t = new Date(); setSv(dirty ? "dirty" : "ok", dirty ? "Perubahan belum disimpan..." : "Tersimpan " + t.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })); if (dirty) save(false);
      }, function () { busy = false; dirty = true; retry++; setSv("err", "Gagal menyimpan. Mencoba lagi..."); if (retry < 4) timer = setTimeout(run, 2500 * retry); });
    }
    function apply(p, v) { if (p === "date") date = v; else set(C0, p, v); progress(); save(false); }
    view.addEventListener("input", function (e) {
      var el = e.target.closest("[data-p]"); if (!el || el.type === "checkbox" || el.type === "radio") return;
      var v = el.type === "range" ? Number(el.value) : el.value; if (el.type === "range") { var o = d.getElementById("o-" + el.dataset.p); if (o) o.textContent = v; }
      apply(el.dataset.p, v);
    });
    view.addEventListener("change", function (e) {
      var el = e.target.closest("[data-p]"); if (!el) return; var p = el.dataset.p;
      if (el.type === "checkbox" && el.dataset.v !== undefined) { var a = (get(C0, p) || []).slice(), i = a.indexOf(el.dataset.v); if (el.checked && i < 0) a.push(el.dataset.v); if (!el.checked && i > -1) a.splice(i, 1); apply(p, a); }
      else if (el.type === "checkbox") { set(C0, p, el.checked); if (p === "features.gift") $("#giftf").hidden = !el.checked; if (p === "features.rsvp") { var rf = $("#rsvpf"); if (rf) rf.hidden = !el.checked; } progress(); save(false); }
      else if (el.type === "radio") { if (el.checked) apply(p, el.value); }
      else if (el.tagName === "SELECT") apply(p, el.dataset.num ? Number(el.value) : el.value);
    });
    var ax = $("#acc-x"); if (ax) ax.addEventListener("click", function () { C0.design2d.accent = ""; var c = $("#e-design2d\\.accent"); if (c) c.value = (PCOL[C0.design2d.palette] || PCOL.lavender)[0]; save(false); });
    $("#sv-b").addEventListener("click", function () { retry = 0; save(true); });
    d.addEventListener("visibilitychange", function () { if (d.hidden && dirty && !busy) { clearTimeout(timer); run(); } });
    addEventListener("beforeunload", function (e) { if (dirty || busy) { e.preventDefault(); e.returnValue = ""; } });
    function resize(file) { return new Promise(function (res, rej) { var img = new Image(), u = URL.createObjectURL(file); img.onload = function () { var m = 1600, s = Math.min(1, m / Math.max(img.width, img.height)), c = d.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(function (b) { b ? res(b) : rej(); }, "image/webp", 0.85); }; img.onerror = function () { URL.revokeObjectURL(u); rej(); }; img.src = u; }); }
    function upload(file) {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return Promise.reject("Hanya PNG, JPG, atau WebP.");
      if (file.size > 15 * 1024 * 1024) return Promise.reject("Ukuran foto maksimal 15 MB.");
      return resize(file).then(function (b) { var cap = Math.min(3, (plan && Number(plan.upload_max_mb)) || 3) * 1048576; if (b.size > cap) throw "Foto terlalu besar setelah dikecilkan (maksimal " + (cap / 1048576) + " MB untuk paket ini)."; var path = U.id + "/" + inv.id + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 7) + ".webp"; return sb.storage.from("invitation-media").upload(path, b, { contentType: "image/webp" }).then(function (r) { if (r.error) throw "Gagal mengunggah foto. Coba lagi."; return sb.storage.from("invitation-media").getPublicUrl(path).data.publicUrl; }); }, function () { throw "Foto tidak bisa dibaca."; });
    }
    var uc = $("#up-c"), ug = $("#up-g");
    if (uc) uc.onchange = function () { var f = uc.files[0]; if (!f) return; $("#er-c").textContent = "Mengunggah..."; upload(f).then(function (u) { C0.photos.cover = u; $("#cv").innerHTML = '<img src="' + esc(u) + '" alt="Foto sampul">'; $("#er-c").textContent = ""; progress(); save(true); }, function (m) { $("#er-c").textContent = typeof m === "string" ? m : "Gagal mengunggah."; }); uc.value = ""; };
    if (ug) ug.onchange = function () {
      var fs = Array.prototype.slice.call(ug.files), room = GMAX - C0.photos.gallery.length, er = $("#er-g"); er.textContent = ""; if (!fs.length) return; if (room <= 0) { er.textContent = "Galeri sudah penuh (" + GMAX + " foto)."; ug.value = ""; return; } if (fs.length > room) { er.textContent = "Hanya " + room + " foto pertama yang diunggah (batas galeri)."; fs = fs.slice(0, room); }
      er.textContent += (er.textContent ? " " : "") + "Mengunggah..."; Promise.all(fs.map(function (f) { return upload(f).then(function (u) { return { u: u }; }, function (m) { return { e: m }; }); })).then(function (rs) { var bad = rs.filter(function (x) { return x.e; }); rs.forEach(function (x) { if (x.u) C0.photos.gallery.push(x.u); }); er.textContent = bad.length ? (typeof bad[0].e === "string" ? bad[0].e : "Sebagian foto gagal diunggah.") : ""; gallery(); save(true); }); ug.value = "";
    };
    $("#gl").addEventListener("click", function (e) { var b = e.target.closest("[data-rm]"); if (!b) return; var i = Number(b.dataset.rm), u = C0.photos.gallery[i]; C0.photos.gallery.splice(i, 1); gallery(); progress(); save(true); var p = u && u.split("/invitation-media/")[1]; if (p) sb.storage.from("invitation-media").remove([p]); });
    function flush() { clearTimeout(timer); if (dirty && !busy) { run(); } return new Promise(function (res) { (function w(n) { if (!dirty && !busy) return res(); if (n > 40 || state === "err") return res(); setTimeout(function () { w(n + 1); }, 150); })(0); }); }
    $("#pv-b").addEventListener("click", function () { if (pend) { goPayNow(inv); return; } if (!locked && showVal()) return; goPv(this); });
    function goPv(btn) { btn.disabled = true; btn.textContent = "Menyimpan..."; flush().then(function () { location.href = "/preview?id=" + encodeURIComponent(inv.id); }); }
    var cb = $("#bn-cancel"); if (cb) cb.addEventListener("click", function () { cancelPay(inv, cb); });
    var cp = $("#bn-copy"); if (cp) cp.addEventListener("click", function () { copyText(cp.dataset.u, cp); });
    /* ---- accordion, kelengkapan per bagian, validasi, preview langsung ---- */
    var secIds = secs.map(function (x) { return x[0]; }), by = {}; (avOpts || []).forEach(function (o) { by[o.slot] = o; });
    var REQ = {
      info: function () { var r = [["Nama acara", !!(C0.names.a || "").trim()]]; if (couple && lab[1]) r.push(["Nama pasangan", !!(C0.names.b || "").trim()]); return r; },
      mempelai: avChecks,
      waktu: function () { return [["Tanggal", !!date], ["Jam mulai", !!C0.event.start], ["Lokasi", !!(C0.event.venue || "").trim()]]; },
      foto: function () { return [["Foto sampul", !!C0.photos.cover], ["Foto galeri", C0.photos.gallery.length > 0]]; },
      design: function () { return [[ENG ? "Tema" : "Palet", !!(get(C0, "design2d.theme") || get(C0, "design2d.palette"))]]; },
      scene: function () { return [["Scene", !!get(C0, "scene.preset")]]; },
      kamera: function () { return [["Kamera", !!get(C0, "camera.path")]]; },
      venue: function () { return [["Scene", !!get(C0, "scene.preset")], ["Area", Object.keys(get(C0, "venue.areas") || {}).some(function (k) { return C0.venue.areas[k]; })]]; },
      avatar: function () { return [["Avatar tamu", (get(C0, "live.avatars") || []).length > 0]]; },
      fitur: giftReq, interaktif: giftReq
    };
    function giftReq() { return C0.features.gift ? [["Bank", !!(C0.gift.bank || "").trim()], ["Nomor rekening", !!(C0.gift.number || "").trim()], ["Atas nama", !!(C0.gift.holder || "").trim()]] : []; }
    function secStat(id) { var f = REQ[id], r = f ? f() : []; return r.length ? [r.filter(function (x) { return x[1]; }).length, r.length] : null; }
    function paintSecs() {
      secIds.forEach(function (k) {
        var st = secStat(k), el = d.getElementById("s-" + k), n = $('.ed nav a[data-nv="' + k + '"]'), cls = !st ? "opt" : st[0] === st[1] ? "ok" : st[0] ? "part" : "todo", txt = !st ? "Opsional" : st[0] === st[1] ? "Lengkap" : st[0] + " dari " + st[1];
        if (!el) return; el.dataset.st = cls; el.querySelector(".ast").textContent = txt; if (n) { n.dataset.st = cls; n.querySelector("small").textContent = txt; }
      });
    }
    function setOpen(id) {
      secIds.forEach(function (k) { var b = d.getElementById("b-" + k), h = $('[data-ac="' + k + '"]'), o = k === id; if (!b) return; b.hidden = !o; h.setAttribute("aria-expanded", o ? "true" : "false"); d.getElementById("s-" + k).classList.toggle("open", o); });
      $$(".ed nav a").forEach(function (a) { a.classList.toggle("on", a.dataset.nv === id); });
    }
    function goSec(id) { setOpen(id); var el = d.getElementById("s-" + id); if (el) el.scrollIntoView({ block: "start", behavior: "smooth" }); }
    view.addEventListener("click", function (e) {
      var h = e.target.closest(".ach"); if (h) { setOpen(h.getAttribute("aria-expanded") === "true" ? "" : h.dataset.ac); return; }
      var n = e.target.closest(".ed nav a"); if (n) { e.preventDefault(); goSec(n.dataset.nv); }
    });
    /* validasi bidang wajib */
    function vList() {
      var r = [], must = function (p, ok, m, sec) { if (!ok) r.push([p, m, sec]); };
      must("names.a", !!(C0.names.a || "").trim(), lab[0] + " wajib diisi.", "info");
      if (couple && lab[1]) must("names.b", !!(C0.names.b || "").trim(), lab[1] + " wajib diisi.", "info");
      must("date", !!date, "Tanggal acara wajib diisi.", "waktu"); must("event.start", !!C0.event.start, "Jam mulai wajib diisi.", "waktu"); must("event.venue", !!(C0.event.venue || "").trim(), "Nama lokasi wajib diisi.", "waktu");
      if (C0.event.maps && !/^https?:\/\//i.test(C0.event.maps)) r.push(["event.maps", "Tautan harus diawali https://", "waktu"]);
      if (C0.event.end && C0.event.start && C0.event.end < C0.event.start) r.push(["event.end", "Jam selesai harus setelah jam mulai.", "waktu"]);
      var gs = pkg === "luxe" ? "interaktif" : "fitur";
      if (C0.features.video && String(get(C0, "live.videoUrl") || "").trim() && !/^https:\/\/(((www|m)\.)?youtube\.com\/(watch\?(.*&)?v=|embed\/|shorts\/)|youtu\.be\/)[A-Za-z0-9_-]{11}([?&#].*)?$|^https:\/\/[^\s"'<>]+\.(mp4|webm)(\?[^\s"'<>]*)?$/i.test(String(get(C0, "live.videoUrl")).trim())) must("live.videoUrl", false, "Tautan video harus https:// ke YouTube atau file .mp4/.webm.", "interaktif");
      if (C0.features.gift) { must("gift.bank", !!(C0.gift.bank || "").trim(), "Nama bank / e-wallet wajib diisi.", gs); must("gift.number", /^[0-9][0-9 \-]{3,39}$/.test((C0.gift.number || "").trim()), "Nomor rekening wajib diisi (hanya angka, minimal 4 digit).", gs); must("gift.holder", !!(C0.gift.holder || "").trim(), "Atas nama wajib diisi.", gs); }
      if (pkg === "luxe") must("live.avatars", (get(C0, "live.avatars") || []).length > 0, "Pilih minimal satu avatar untuk tamu.", "avatar");
      return r;
    }
    function showMsg(p, m) {
      if (p === "live.avatars") { var c = $("#avcnt"); if (c) { c.classList.toggle("bad", !!m); c.dataset.m = m || ""; avCount(); } return; }
      var el = d.getElementById("e-" + p); if (!el) return; var f = el.closest(".f"), x = f.querySelector(".ferr"); el.setAttribute("aria-invalid", m ? "true" : "false");
      if (m) { if (!x) { x = d.createElement("small"); x.className = "ferr"; x.id = "fe-" + p; x.setAttribute("role", "alert"); f.appendChild(x); } x.textContent = m; el.setAttribute("aria-describedby", x.id); } else if (x) { x.remove(); el.removeAttribute("aria-describedby"); }
    }
    function vField(p) { var l = vList().filter(function (x) { return x[0] === p; })[0]; showMsg(p, l ? l[1] : ""); }
    function showVal() {
      var l = vList(), box = $("#vsum"); l.forEach(function (x) { showMsg(x[0], x[1]); });
      if (!l.length) { box.hidden = true; return false; }
      box.hidden = false; box.innerHTML = "<b>Lengkapi " + l.length + " isian wajib sebelum melihat preview penuh:</b><ul>" + l.map(function (x) { return '<li><a href="#s-' + x[2] + '" data-vg="' + x[0] + '">' + esc(x[1]) + "</a></li>"; }).join("") + '</ul><button type="button" class="btn o" id="vgo">Tetap lihat preview</button>';
      var first = l[0]; goSec(first[2]); setTimeout(function () { var f = d.getElementById("e-" + first[0]); if (f) f.focus({ preventScroll: true }); }, 50);
      return true;
    }
    view.addEventListener("click", function (e) {
      if (e.target.id === "vgo") { goPv($("#pv-b")); return; }
      var a = e.target.closest("[data-vg]"); if (a) { e.preventDefault(); var l = vList().filter(function (x) { return x[0] === a.dataset.vg; })[0]; if (l) { goSec(l[2]); var f = d.getElementById("e-" + l[0]); if (f) f.focus({ preventScroll: true }); } }
    });
    view.addEventListener("focusout", function (e) { var el = e.target.closest && e.target.closest("[data-p]"); if (el && !locked && el.type !== "radio") vField(el.dataset.p); });
    view.addEventListener("input", function (e) { var el = e.target.closest("[data-p]"); if (el && el.getAttribute("aria-invalid") === "true") vField(el.dataset.p); });
    view.addEventListener("change", function (e) { var el = e.target.closest("[data-p]"); if (el && (el.dataset.p === "live.avatars" || el.dataset.p === "features.gift")) vField(el.dataset.p); if (el && el.dataset.p === "features.video") { var vf = $("#videof"); if (vf) vf.hidden = !get(C0, "features.video"); } if (el && el.dataset.p === "features.gift") ["gift.bank", "gift.number", "gift.holder"].forEach(function (q) { showMsg(q, ""); }); });
    /* avatar tamu: jumlah dan pratinjau */
    function avCount() { var c = $("#avcnt"); if (!c) return; var n = (get(C0, "live.avatars") || []).length, t = ids(caps.avatars).length; c.textContent = c.dataset.m || (n + " dari " + t + " avatar dipilih"); }
    function avShow(v) { var o = by[v], i = $("#avpi"); if (!i) return; var nm = (opts(caps.avatars).filter(function (x) { return x[0] === v; })[0] || [v, v])[1]; i.innerHTML = (o ? avThumb(o) : '<span class="av3d" aria-hidden="true">3D</span>') + "<b>" + esc(nm) + "</b>" + (o ? "<span>" + (o.side === "bride" ? "Karakter wanita" : o.side === "groom" ? "Karakter pria" : "Karakter") + "</span>" : "<span>Pratinjau gambar belum tersedia untuk avatar ini.</span>"); }
    var avl = $(".avsel"); if (avl) { ["mouseover", "focusin"].forEach(function (ev) { avl.addEventListener(ev, function (e) { var c = e.target.closest(".avc input,.avc"); if (!c) return; var inp = c.tagName === "INPUT" ? c : c.querySelector("input"); if (inp) avShow(inp.dataset.v); }); }); avl.addEventListener("change", function (e) { if (e.target.dataset.v) avShow(e.target.dataset.v); }); }
    /* preview langsung */
    function ovl(base, over) { var o = JSON.parse(JSON.stringify(base)); Object.keys(over || {}).forEach(function (k) { var v = over[k]; if (v && typeof v === "object" && !Array.isArray(v) && o[k] && typeof o[k] === "object" && !Array.isArray(o[k])) o[k] = ovl(o[k], v); else if (v === "" || v == null || (Array.isArray(v) && !v.length && Array.isArray(o[k]) && o[k].length && k !== "avatars" && k !== "objects" && k !== "decorations")) return; else o[k] = v; }); return o; }
    var lpT, lpMode = "m", lpEdit = "";
    var TEXTP = ["names.a", "names.b", "welcome", "texts.opening", "texts.quote", "texts.closing", "cinematic.subtitle", "cinematic.title", "event.venue", "event.address", "live.greeting"];
    function secOf(p) {
      var m = { names: "info", welcome: "info", date: "waktu", event: "waktu", "photos": "foto", texts: "teks", features: pkg === "luxe" ? "interaktif" : "fitur", gift: pkg === "luxe" ? "interaktif" : "fitur", music: "musik", design2d: "design", camera: "kamera", anim: "animasi", cinematic: "sinema", venue: "venue", avatars: "mempelai" }, k = p.split(".")[0];
      if (k === "scene") return pkg === "luxe" ? "venue" : "scene"; if (k === "live") return "avatar"; return m[k];
    }
    function jump(p) {
      var id = secOf(p); if (!id || secIds.indexOf(id) < 0) return; $("#lpc").classList.remove("open"); goSec(id);
      setTimeout(function () { var f = d.getElementById("e-" + p) || $('#b-' + id + " [data-p^=\"" + p.split(".")[0] + "\"]") || $("#b-" + id + " input,#b-" + id + " select,#b-" + id + " textarea"); var sc = d.getElementById("s-" + id); if (sc) { sc.classList.add("flash"); setTimeout(function () { sc.classList.remove("flash"); }, 1200); } if (f && f.focus) f.focus({ preventScroll: true }); }, 60);
    }
    function inlineEdit(el, p) {
      if (el.isContentEditable) return; var f0 = d.getElementById("e-" + p), max = f0 && f0.maxLength > 0 ? f0.maxLength : 1000;
      lpEdit = p; el.textContent = get(C0, p) || ""; el.contentEditable = "true"; el.classList.add("sel"); el.focus();
      var r = d.createRange(); r.selectNodeContents(el); r.collapse(false); var sl = getSelection(); sl.removeAllRanges(); sl.addRange(r);
      function onIn() { var v = el.textContent; if (v.length > max) { v = v.slice(0, max); el.textContent = v; } apply(p, v); var f = d.getElementById("e-" + p); if (f) f.value = v; }
      function onKey(e) { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); el.blur(); } }
      function onBlur() { el.removeEventListener("input", onIn); el.removeEventListener("keydown", onKey); el.contentEditable = "false"; el.classList.remove("sel"); lpEdit = ""; vField(p); lpDraw(); }
      el.addEventListener("input", onIn); el.addEventListener("keydown", onKey); el.addEventListener("blur", onBlur, { once: true });
    }
    $("#lpv").addEventListener("click", function (e) {
      if (e.target.closest("a,button,label,select,input,form")) e.preventDefault();
      if (locked) return; var el = e.target.closest("[data-ed]"); if (!el) return; var p = el.dataset.ed;
      if (TEXTP.indexOf(p) > -1) inlineEdit(el, p); else jump(p);
    });
    function lpDraw() {
      if (ENG || S3) return; /* engine 2D / film 3D: tampilan lewat iframe, bukan renderStage */
      var h = $("#lpi"), box = $("#lpv"); if (!h || !box || lpEdit) return; var w = lpMode === "m" ? 390 : 900, top = box.scrollTop; h.style.width = w + "px"; h.className = "lpi" + (lpMode === "m" ? " mob" : "");
      var ca = C0.avatars || {}, c2 = C0, dt = date;
      try { if (tpl) { c2 = ovl(sampleContent(pkg, tpl), C0); dt = date || new Date(Date.now() + 120 * 864e5).toISOString().slice(0, 10); } } catch (e) { c2 = C0; }
      h.className += " stage pk-" + pkg;
      EDIT = !locked;
      try { renderStage({ pkg: pkg, cat: cat, date: dt, c: c2, tpl: tpl, caps: caps, inv: inv, av: { options: avOpts || [], demo: !(ca.groom || ca.bride) } }, h); } catch (e) { h.textContent = "Preview tidak dapat ditampilkan."; } finally { EDIT = false; }
      var z = (box.clientWidth - 20) / w; h.style.zoom = z > 0 && z < 1 ? z : 1; box.scrollTop = top;
    }
    function lp(now) { clearTimeout(lpT); lpT = setTimeout(lpDraw, now ? 0 : 250); }
    $$("input[name=lpd]").forEach(function (r) { r.addEventListener("change", function () { lpMode = r.value; lpDraw(); }); });
    $("#lp-o").addEventListener("click", function () { $("#lpc").classList.add("open"); lpDraw(); }); $("#lp-x").addEventListener("click", function () { $("#lpc").classList.remove("open"); });
    $("#lpn").innerHTML = pkg === "luxe" ? "Klik elemen di preview untuk mengeditnya. Preview venue memakai tampilan ringkas; bagian yang belum diisi memakai contoh." + (tpl && /^\/live/.test(tpl.demo || "") ? ' <a target="_blank" rel="noopener" href="' + esc(tpl.demo) + '">Buka demo 3D template ini</a>' : "") : "Klik teks di preview untuk mengetik langsung, atau klik bagian lain untuk membuka pengaturannya. Bagian yang belum diisi memakai contoh.";
    addEventListener("resize", function () { lp(); });
    /* Pengulang (palet Dress Code) juga dipakai editor tanpa mesin 2D (Luxe dan Essential lama); engBind() hanya dipasang untuk ENG/S3 dan sudah menangani semua REP di sana. */
    if (!(ENG || S3)) view.addEventListener("click", function (e) {
      var a = e.target.closest("[data-add]"), dl = e.target.closest("[data-del]");
      if (a && REP[a.dataset.add]) { var k = a.dataset.add, blank = {}; REP[k].f.forEach(function (f) { blank[f[0]] = f[2].def || ""; }); repList(k).push(blank); $("#rep-" + k).innerHTML = repHtml(k); save(false); var it = $$("#rep-" + k + " .rep-it"); if (it.length) { var inp = it[it.length - 1].querySelector("input,textarea"); if (inp) inp.focus(); } }
      if (dl && REP[dl.dataset.del]) { var k2 = dl.dataset.del; repList(k2).splice(Number(dl.dataset.i), 1); $("#rep-" + k2).innerHTML = repHtml(k2); save(false); }
    });
    if (ENG || S3) { engBind(); [$("#lpc"), $("#lp-o")].forEach(function (x) { if (x) x.hidden = true; }); }
    progress(); lpDraw();
    (function () { var hm = (location.hash || "").match(/^#s-(\w+)/); if (hm && secIds.indexOf(hm[1]) > -1) { setOpen(hm[1]); return; } var first = secIds.filter(function (k) { var st = secStat(k); return st && st[0] < st[1]; })[0] || secIds[0]; setOpen(first); })();
    if (restored) { save(true); toast("Perubahan terakhir yang belum tersimpan sudah dipulihkan dari perangkat ini."); }
    /* Undangan lama yang belum pernah menyimpan pilihan bawaan wajib (scene 3D / warna 2D): simpan sekali supaya checkout tidak menolak "Scene 3D"/"Warna undangan". */
    else if (!locked && ((pkg === "signature" || pkg === "luxe") ? !get(inv.content || {}, "scene.preset") : pkg === "essential" ? !get(inv.content || {}, "design2d.palette") : false)) save(true);
    gallery(); setSv("ok", "Tersimpan");
    // draft baru belum punya nilai bawaan paket di database: simpan sekali agar validasi publikasi server melihatnya
    var sv0 = inv.content || {}; if (!locked && inv.status === "draft" && (PKEYS[pkg] || []).some(function (k) { return sv0[k] === undefined; })) save(true);
  }

  /* ================= 6. PREVIEW (berbeda untuk tiap paket) ================= */
  function tz(c) { return { WIB: "+07:00", WITA: "+08:00", WIT: "+09:00" }[c.event.tz] || "+07:00"; }
  var EDIT = false;
  function da(p) { return EDIT ? ' data-ed="' + p + '"' : ""; }
  function titleOf(x) { var c = x.c; if (EDIT) { var a = '<span data-ed="names.a">' + esc(c.names.a || "...") + "</span>"; return (x.cat === "wedding" || x.cat === "engagement") && c.names.b ? a + ' &amp; <span data-ed="names.b">' + esc(c.names.b) + "</span>" : a; } return (x.cat === "wedding" || x.cat === "engagement") && c.names.b ? esc(c.names.a || "...") + " &amp; " + esc(c.names.b) : esc(c.names.a || x.inv.title || "Undangan"); }
  function r2d(x) {
    var c = x.c, g = c.design2d, pal = PCOL[g.palette] || PCOL.lavender, acc = /^#[0-9a-f]{6}$/i.test(g.accent || "") ? g.accent : pal[0], ff = (FONTS[g.font] || FONTS.romantic)[0];
    var ts = x.date ? Date.parse(x.date + "T" + (c.event.start || "00:00") + ":00" + tz(c)) : NaN, gal = c.photos.gallery || [];
    var maps = /^https?:\/\//i.test(c.event.maps || "") ? '<a class="i2-btn" target="_blank" rel="noopener" href="' + esc(c.event.maps) + '">Buka peta</a>' : "";
    return '<div class="i2" style="--ac:' + acc + ";--bg2:" + pal[1] + ";--ff:" + ff + '"><header class="i2-h"' + (c.photos.cover ? ' style="background-image:linear-gradient(180deg,rgba(0,0,0,.25),rgba(0,0,0,.55)),url(' + esc(c.photos.cover) + ')"' : "") + "><small" + da("texts.opening") + ">" + esc(c.texts.opening || "Dengan penuh syukur, kami mengundang Anda") + "</small><h1>" + titleOf(x) + "</h1><p" + da("date") + ">" + esc(x.date ? fdate(x.date, true) : "Tanggal belum diisi") + "</p></header>" +
      (c.welcome ? '<section class="i2-s"><p class="i2-w"' + da("welcome") + ">" + esc(c.welcome) + "</p></section>" : "") +
      (c.texts.quote ? '<section class="i2-s q"><p' + da("texts.quote") + ">&ldquo;" + esc(c.texts.quote) + "&rdquo;</p></section>" : "") +
      (c.features.countdown && !isNaN(ts) ? '<section class="i2-s"' + da("features.countdown") + '><h2>Menuju hari bahagia</h2><div class="i2-cd" data-ts="' + ts + '"><b>0</b><span>hari</span><b>0</b><span>jam</span><b>0</b><span>menit</span><b>0</b><span>detik</span></div></section>' : "") +
      '<section class="i2-s"><h2>Waktu &amp; Tempat</h2><div class="i2-card"><b' + da("date") + ">" + esc(x.date ? fdate(x.date, true) : "-") + "</b><span" + da("event.start") + ">" + esc(c.event.start ? c.event.start + (c.event.end ? " - " + c.event.end : "") + " " + c.event.tz : "Jam belum diisi") + "</span><b" + da("event.venue") + ">" + esc(c.event.venue || "Lokasi belum diisi") + "</b><span" + da("event.address") + ">" + esc(c.event.address || "") + "</span>" + (c.sections.map ? maps : "") + "</div></section>" +
      (c.sections.gallery && gal.length ? '<section class="i2-s"' + da("photos.gallery") + '><h2>Galeri</h2><div class="i2-g">' + gal.map(function (u) { return '<img src="' + esc(u) + '" alt="" loading="lazy">'; }).join("") + "</div></section>" : "") +
      (c.features.rsvp ? '<section class="i2-s"' + da("features.rsvp") + '><h2>RSVP</h2><form class="i2-f" data-demo><input placeholder="Nama Anda" aria-label="Nama Anda"><select aria-label="Kehadiran"><option>Hadir</option><option>Tidak hadir</option></select><button class="i2-btn" type="submit">Kirim konfirmasi</button></form></section>' : "") +
      (c.features.guestbook ? '<section class="i2-s"' + da("features.guestbook") + '><h2>Buku ucapan</h2><div class="i2-card"><b>Contoh ucapan</b><span>Barakallah, semoga menjadi keluarga yang sakinah.</span></div></section>' : "") +
      (c.features.gift && (c.gift.bank || c.gift.number) ? '<section class="i2-s"' + da("gift.bank") + '><h2>Hadiah digital</h2><div class="i2-card"><b>' + esc(c.gift.bank) + "</b><span>" + esc(c.gift.number) + "</span><span>a.n. " + esc(c.gift.holder) + "</span></div></section>" : "") +
      '<footer class="i2-f2"' + da("texts.closing") + '>' + esc(c.texts.closing || "Terima kasih atas doa dan kehadiran Anda.") + (c.music.enabled ? '<em>&#9835; Musik latar aktif</em>' : "") + "</footer></div>";
  }
  function rCin(x) {
    var c = x.c, sc = c.scene.preset || "", tone = /night/.test(sc) ? "night" : /dusk/.test(sc) ? "dusk" : "day", dur = Math.max(6, 34 - c.camera.speed * 2.6), n = Math.min(44, Math.round(c.anim.intensity * 4)), pt = c.anim.particles, ps = "";
    if (pt !== "none") for (var i = 0; i < n; i++) { var r = function (k) { return ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1; }; ps += '<i class="pt ' + pt + '" style="left:' + (r(1) * 100).toFixed(1) + "%;animation-delay:-" + (r(2) * 12).toFixed(1) + "s;animation-duration:" + (8 + r(3) * 9).toFixed(1) + "s;--s:" + (6 + r(4) * 9).toFixed(0) + 'px"></i>'; }
    var nm = function (arr, id) { var f = (Array.isArray(arr) ? arr : []).filter(function (o) { return (o.id || o) === id; })[0]; return f ? (f.name || f) : id; };
    var objs = (c.scene.objects || []).map(function (o) { return nm(x.caps.objects, o); });
    return '<div class="cin g-' + c.cinematic.grade + '"><div class="cin-st"><div class="cin-bg cam-' + c.camera.path + '"' + da("scene.preset") + ' style="background-image:url(' + esc(x.tpl && x.tpl.img || c.photos.cover || "") + ");animation-duration:" + dur + 's"></div><div class="cin-tone ' + tone + '"></div>' + ps + (c.cinematic.letterbox ? '<div class="cin-lb t"></div><div class="cin-lb b"></div>' : "") +
      '<div class="cin-t in-' + c.anim.intro + '"><small' + da("cinematic.subtitle") + ">" + esc(c.cinematic.subtitle || (x.date ? fdate(x.date) : "")) + "</small><h1>" + (c.cinematic.title ? (EDIT ? '<span data-ed="cinematic.title">' + esc(c.cinematic.title) + "</span>" : esc(c.cinematic.title)) : titleOf(x)) + "</h1><p" + da("event.venue") + ">" + esc(c.event.venue || "") + "</p></div></div>" +
      '<div class="cin-info"><span' + da("scene.preset") + '>Scene: <b>' + esc(nm(x.caps.scenes, sc) || "-") + "</b></span><span" + da("camera.path") + ">Kamera: <b>" + esc(CAMN[c.camera.path] || c.camera.path) + " (kecepatan " + c.camera.speed + ")</b></span><span" + da("anim.intro") + ">Animasi: <b>" + esc(INTN[c.anim.intro] || c.anim.intro) + "</b></span><span" + da("anim.particles") + ">Efek: <b>" + esc(PARN[pt] || pt) + "</b></span><span" + da("scene.objects") + ">Objek: <b>" + esc(objs.join(", ") || "-") + '</b></span></div><button type="button" class="btn o sm" id="replay">Putar ulang</button><p class="fine">Simulasi pratinjau pengaturan Anda. Render 3D penuh memakai engine template saat undangan tayang.</p></div>';
  }
  var AREAI = { resepsi: "Area Resepsi", kuliner: "Area Kuliner", photobooth: "Photo Booth", galeri: "Galeri Foto" };
  function rLive(x) {
    var c = x.c, sc = c.scene.preset || "", tone = /night/.test(sc) ? "night" : /dusk/.test(sc) ? "dusk" : "day", nm = function (arr, id) { var f = (Array.isArray(arr) ? arr : []).filter(function (o) { return (o.id || o) === id; })[0]; return f ? (f.name || f) : id; };
    var areas = Object.keys(c.venue.areas || {}).filter(function (k) { return c.venue.areas[k]; }), av = c.live.avatars || [], dec = c.venue.decorations || [];
    return '<div class="lv"><div class="lv-h"><div class="lv-bg"' + da("scene.preset") + ' style="background-image:url(' + esc(x.tpl && x.tpl.img || "") + ')"></div><div class="cin-tone ' + tone + '"></div><div class="lv-t"><small' + da("scene.preset") + '>Virtual venue &middot; ' + esc(nm(x.caps.scenes, sc) || "") + "</small><h1>" + titleOf(x) + "</h1><p" + da("event.venue") + ">" + esc(x.date ? fdate(x.date, true) : "") + " &middot; " + esc(c.event.venue || "") + "</p></div>" + (c.live.greeting ? '<div class="lv-b"' + da("live.greeting") + ">" + esc(c.live.greeting) + "</div>" : "") + "</div>" +
      '<div class="lv-g"><section class="card"' + da("venue.areas") + '><h3>Denah venue</h3>' + (areas.length ? '<div class="lv-a">' + areas.map(function (a) { return "<div><b>" + esc(nm(x.caps.areas, a) || AREAI[a] || a) + "</b><span>" + (a === "galeri" ? c.photos.gallery.length + " foto dipajang" : "Dapat dikunjungi tamu") + "</span></div>"; }).join("") + "</div>" : "<p class=\"sub\">Belum ada area aktif.</p>") + '</section><section class="card"' + da("live.avatars") + '><h3>Avatar tamu</h3>' + (av.length ? '<div class="seg chs" id="avs">' + av.map(function (a, i) { return '<label class="sgi"><input type="radio" name="av" value="' + esc(a) + '"' + (i === 0 ? " checked" : "") + "><span>" + esc(nm(x.caps.avatars, a)) + "</span></label>"; }).join("") + '</div><p class="sub" id="av-n">' + (c.live.allowSelect ? "Tamu bebas memilih karakter ini saat masuk venue." : "Tamu memakai avatar pertama.") + "</p>" : '<p class="sub">Belum ada avatar yang diaktifkan.</p>') + '</section><section class="card"' + da("venue.decorations") + '><h3>Dekorasi</h3><div class="tags">' + (dec.length ? dec.map(function (a) { return '<span class="tag">' + esc(nm(x.caps.decorations, a)) + "</span>"; }).join("") : '<span class="sub">Tanpa dekorasi tambahan</span>') + '</div></section><section class="card"' + da("features.rsvp") + '><h3>Fitur interaktif</h3><div class="tags">' + [c.features.rsvp ? "RSVP" : "", c.features.guestbook ? "Ucapan" : "", c.features.countdown ? "Hitung mundur" : "", c.features.gift ? "Hadiah digital" : "", c.music.enabled ? "Musik latar" : ""].filter(Boolean).map(function (f) { return '<span class="tag">' + f + "</span>"; }).join("") + "</div></section></div>" +
      (x.tpl && /^\/live/.test(x.tpl.demo || "") ? '<a class="btn o" target="_blank" rel="noopener" href="' + esc(x.tpl.demo) + '">Coba demo Live Guest template ini</a>' : "") + '<p class="fine">Denah mengikuti pengaturan Anda. Pengalaman 3D penuh dapat dicoba di demo template.</p></div>';
  }
  function renderStage(x, host) {
    var demoEng = x.pkg === "essential" && !(x.inv && x.inv.id) && !!engTheme(x.tpl); /* demo publik: tampilkan template asli, bukan ringkasan generik */
    if (x.pkg === "essential" && (isEngine(x.tpl) || demoEng)) {
      var src = x.inv && x.inv.id ? "/undangan?preview=" + encodeURIComponent(x.inv.id) : "/undangan?demo=1&theme=" + encodeURIComponent(engTheme(x.tpl) || x.tpl.themeKey || x.tpl.slug);
      host.innerHTML = '<iframe class="eng-fr" src="' + esc(src) + '" title="Pratinjau undangan" allow="autoplay"></iframe>'; return;
    }
    if (x.pkg === "signature" && x.tpl && x.tpl.themeKey && /^\/assets-signature\//.test(x.tpl.demo || "")) {
      var s3 = x.inv && x.inv.id ? "/assets-signature/invite/index?preview=" + encodeURIComponent(x.inv.id) + "&theme=" + encodeURIComponent(x.tpl.themeKey) : x.tpl.demo;
      host.innerHTML = '<iframe class="eng-fr" src="' + esc(s3) + '" title="Pratinjau undangan 3D" allow="autoplay; fullscreen"></iframe>'; return;
    }
    host.innerHTML = x.pkg === "essential" ? r2d(x) : x.pkg === "signature" ? rCin(x) : rLive(x);
    host.insertAdjacentHTML("beforeend", avatarBlock(x));
    $$(".i2-cd", host).forEach(function (el) { var ts = Number(el.dataset.ts); function t() { var s = Math.max(0, Math.floor((ts - Date.now()) / 1000)), b = el.querySelectorAll("b"); b[0].textContent = Math.floor(s / 86400); b[1].textContent = Math.floor(s % 86400 / 3600); b[2].textContent = Math.floor(s % 3600 / 60); b[3].textContent = s % 60; } t(); var iv = setInterval(function () { if (!d.body.contains(el)) clearInterval(iv); else t(); }, 1000); });
    $$("form[data-demo]", host).forEach(function (f) { f.addEventListener("submit", function (e) { e.preventDefault(); toast("Contoh tampilan. RSVP aktif setelah undangan dipublikasikan."); }); });
    var rp = $("#replay", host); if (rp) rp.onclick = function () { renderStage(x, host); };
    var avs = $("#avs", host); if (avs) avs.addEventListener("change", function () { var n = $("#av-n", host); if (n) n.textContent = "Contoh: tamu memakai karakter terpilih."; });
  }
  function sampleContent(pkg, tpl) {
    var c = fullContent(pkg, tpl.caps, { names: { a: "Sinta", b: "Raka" }, welcome: "Dengan penuh rasa syukur, kami mengundang Anda untuk hadir di hari bahagia kami.", event: { start: "10:00", end: "13:00", tz: "WIB", venue: "Gedung Serbaguna Kenanga", address: "Jl. Kenanga No. 12, Yogyakarta", maps: "" }, photos: { cover: tpl.img, gallery: [tpl.img, tpl.img, tpl.img] } });
    if (pkg === "essential") c.texts = { opening: "Dengan penuh syukur, kami mengundang Anda", quote: "Dan di antara tanda-tanda kekuasaan-Nya ialah Dia menciptakan pasangan untukmu.", closing: "Terima kasih atas doa dan kehadiran Anda." };
    if (pkg === "signature") c.cinematic.subtitle = "Sebuah kisah yang dimulai di sini";
    if (pkg === "luxe") c.live.greeting = "Selamat datang di hari bahagia kami!";
    return c;
  }
  /* ---- Preview Luxe: pengalaman tamu Live Guest yang sebenarnya (bukan ringkasan konfigurasi) ---- */
  function liveUrl(x) { return x.tpl && /^\/live(\/|$)/.test(x.tpl.demo || "") ? x.tpl.demo : ""; }
  function luxeStage(x, host) {
    var url = liveUrl(x), cur = "d", SZ = { d: [1280, 720], t: [820, 1100], m: [390, 844] };
    if (!url) { host.innerHTML = '<div class="lxn"><b>Demo Live Guest belum tersedia untuk template ini</b><p>Ringkasan pengaturan tidak ditampilkan sebagai pengganti, karena bukan pengalaman tamu yang sebenarnya. Pilih template lain atau hubungi kami.</p></div>'; return; }
    host.innerHTML = '<div class="lxp" id="lxp" style="background-image:url(' + esc(x.tpl.img || "") + ')"><div class="lxp-c"><b>Pengalaman tamu Live Guest</b><span>Masuk ke virtual venue, pilih avatar, bergerak, dan coba fitur interaktif seperti tamu Anda nanti.</span><button type="button" class="btn" id="lx-go">Mulai preview</button></div></div><div class="dvw" id="dvw" hidden><div class="dvf" id="dvf"></div></div>';
    function size() { var w = $("#dvw", host), f = $("#dvf", host); if (!w || w.hidden) return; var sz = SZ[cur], z = Math.min(1, w.clientWidth / sz[0]); f.style.width = sz[0] + "px"; f.style.height = sz[1] + "px"; f.style.zoom = z > 0 ? z : 1; w.style.height = Math.round(sz[1] * (z > 0 ? z : 1)) + "px"; }
    host._lx = function (c) { if (c) cur = c; size(); };
    $("#lx-go", host).addEventListener("click", function () { $("#lxp", host).hidden = true; var w = $("#dvw", host); w.hidden = false; $("#dvf", host).innerHTML = '<iframe title="Preview Live Guest" src="' + esc(url) + '" allow="fullscreen; autoplay" referrerpolicy="same-origin"></iframe>'; size(); });
  }
  function luxeInfo(x, mode) {
    var c = x.c, SEC = { "Nama acara": "info", "Tanggal acara": "waktu", "Jam mulai": "waktu", "Lokasi": "waktu", "Foto sampul": "foto", "Foto galeri": "foto", "Scene venue": "venue", "Area venue": "venue", "Avatar tamu": "avatar", "Avatar mempelai pria": "mempelai", "Avatar mempelai wanita": "mempelai" };
    var ck = baseChecks(c, x.date).concat(extraChecks("luxe", c)); if (c.features.gift) ck.push(["Rekening hadiah", !!(c.gift.bank && c.gift.number && c.gift.holder)]); SEC["Rekening hadiah"] = "interaktif";
    var n = ck.filter(function (v) { return v[1]; }).length, ed = mode === "demo" || mode === "admin" ? "" : "/editor?id=" + encodeURIComponent(x.inv.id) + "#s-";
    var feats = [["RSVP", c.features.rsvp], ["Buku ucapan", c.features.guestbook], ["Live chat", c.features.livechat], ["Photo booth", c.features.photobooth], ["Galeri foto", c.features.gallery], ["Video ucapan", c.features.video], ["Mini games", c.features.games], ["Hadiah digital", c.features.gift]];
    return '<div class="pvinfo">' + (mode === "demo" ? "" : '<section class="card"><h3>Kelengkapan undangan <small>' + n + " dari " + ck.length + '</small></h3><ul class="chk2">' + ck.map(function (v) { return '<li class="' + (v[1] ? "y" : "n") + '">' + (v[1] ? "" : '<a href="' + ed + SEC[v[0]] + '">') + esc(v[0]) + (v[1] ? "" : " &mdash; belum lengkap</a>") + "</li>"; }).join("") + "</ul></section>") +
      '<section class="card"><h3>Fitur Live Guest yang Anda aktifkan</h3><ul class="chk2">' + feats.map(function (f) { return '<li class="' + (f[1] ? "y" : "o") + '">' + esc(f[0]) + " &middot; " + (f[1] ? "aktif" : "nonaktif") + "</li>"; }).join("") + '</ul></section>' +
      '<section class="card full"><h3>Yang perlu Anda ketahui</h3><p class="sub">Preview di atas adalah pengalaman Live Guest asli dari template ini, dengan data contoh. Pengaturan Anda (nama, tanggal, lokasi, avatar, dekorasi, dan fitur di atas) belum diterapkan di demo ini.</p></section></div>';
  }
  function pagePreview() {
    var q = new URLSearchParams(location.search), demo = q.get("demo"), id = q.get("id");
    function shell(x, mode) {
      var head = mode === "demo" ? '<div class="hd"><h1>Contoh template ' + esc(x.tpl.name) + "</h1><p>Contoh tampilan dengan data contoh. Data Anda belum dipakai.</p></div>" : mode === "admin" ? '<div class="hd"><h1>Pratinjau admin</h1><p>Tampilan undangan ' + esc(PK[x.pkg].kind) + " milik pelanggan. Hanya baca.</p></div>" : '<div class="hd"><h1>Preview undangan</h1><p>Periksa tampilan undangan ' + esc(PK[x.pkg].kind) + " Anda. Pembayaran dilakukan setelah Anda puas dengan hasilnya.</p></div>";
      var act = mode === "admin" ? "" : mode === "demo" ? '<a class="btn o" href="/paket">Lihat paket</a><a class="btn" href="/buat?paket=' + x.pkg + "&kategori=" + x.cat + "&template=" + encodeURIComponent(x.tpl.slug) + '">Gunakan template ini</a>' :
        '<a class="btn o" href="/editor?id=' + encodeURIComponent(x.inv.id) + '">Kembali ke Editor</a>' + (x.inv.status === "aktif" ? '<a class="btn" href="/akun#undangan">Ke dashboard</a>' : x.inv.status === "menunggu_pembayaran" ? '<button class="btn" type="button" id="pay-b">Lanjutkan pembayaran</button>' : '<button class="btn" type="button" id="pub-b">Lanjut ke Checkout</button>');
      view.innerHTML = '<div class="fw">' + (mode === "admin" ? "" : mode === "demo" ? '<div class="pkbar"><span class="pkchip"><i>' + PK[x.pkg].icon + "</i>Paket " + PK[x.pkg].name + " &middot; " + PK[x.pkg].kind + "</span></div>" : steps(5, x.pkg)) + head + '<div class="pvbar"><div class="seg" role="radiogroup" aria-label="Ukuran layar"><label class="sgi"><input type="radio" name="dv" value="d" checked><span>Desktop</span></label><label class="sgi"><input type="radio" name="dv" value="t"><span>Tablet</span></label><label class="sgi"><input type="radio" name="dv" value="m"><span>Ponsel</span></label></div><button type="button" class="btn o sm" id="fs-b">Layar penuh</button>' + (x.pkg === "luxe" && liveUrl(x) ? '<a class="btn o sm" id="demo-b" target="_blank" rel="noopener" href="' + esc(liveUrl(x)) + '">Coba Demo</a>' : "") + '<div class="acts pvact">' + act + '</div></div>' + (mode === "own" && x.inv.status === "draft" ? '<p class="fine pvnote">Undangan belum dipublikasikan. Undangan baru aktif setelah pembayaran di checkout terverifikasi.</p>' : "") + '<div class="pvwrap"><div class="stage pk-' + x.pkg + '" id="stage"></div></div>' + (x.pkg === "luxe" ? luxeInfo(x, mode) : "") + '</div>';
      var host = $("#stage"); if (x.pkg === "luxe") luxeStage(x, host); else renderStage(x, host);
      $$("input[name=dv]").forEach(function (i) { i.addEventListener("change", function () { if (!i.checked) return; var w = $(".pvwrap"); w.classList.toggle("mob", i.value === "m"); w.classList.toggle("tab", i.value === "t"); if (host._lx) host._lx(i.value); }); }); try { if (window.matchMedia && matchMedia("(max-width:640px)").matches) { var mr = $("input[name=dv][value=m]"); if (mr) { mr.checked = true; mr.dispatchEvent(new Event("change")); } } } catch (e) {}
      $("#fs-b").addEventListener("click", function () { var w = $(".pvwrap"); if (d.fullscreenElement) d.exitFullscreen(); else if (w.requestFullscreen) w.requestFullscreen(); else toast("Browser ini tidak mendukung layar penuh.", "bad"); });
      addEventListener("resize", function () { if (host._lx) host._lx(); });
      var pb = $("#pub-b"); if (pb) pb.addEventListener("click", function () { openCheckout(x); });
      var pyb = $("#pay-b"); if (pyb) pyb.addEventListener("click", function () { goPayNow(x.inv); });
      if (mode !== "demo" && q.get("publish") === "1" && x.inv.status === "draft") openCheckout(x);
    }
    if (demo) {
      Promise.all([loadTemplate(demo), loadThemes2D()]).then(function (z) { var tpl = z[0];
        if (!tpl) { view.innerHTML = note("Template tidak ditemukan", "Template ini tidak tersedia.", '<a class="btn" href="/paket">Pilih Paket</a>'); return; }
        var cat = tpl.cats[0] || "wedding"; loadAvatarOpts(tpl.slug, null).then(function (ao) { shell({ pkg: tpl.pkg, cat: cat, av: { options: ao || [], demo: true }, date: new Date(Date.now() + 120 * 864e5).toISOString().slice(0, 10), c: sampleContent(tpl.pkg, tpl), tpl: tpl, caps: tpl.caps, inv: { title: tpl.name } }, "demo"); });
      }); return;
    }
    if (!id) { view.innerHTML = note("Undangan tidak ditemukan", "Buka preview dari editor undangan.", '<a class="btn" href="/akun#undangan">Undangan Saya</a>'); return; }
    sb.from("invitations").select("id,title,category,template_id,package_type,slug,status,event_date,content,moderation,public_url,expires_at,theme_key").eq("id", id).maybeSingle().then(function (r) {
      var inv = r.data; if (r.error || !inv) { view.innerHTML = note("Undangan tidak ditemukan", "Undangan ini tidak ada atau bukan milik akun Anda.", '<a class="btn" href="/akun#undangan">Undangan Saya</a>'); return; }
      Promise.all([loadTemplate(inv.template_id), loadPlans()]).then(function (z) {
        var tpl = z[0], pkg = pkgOk(inv.package_type) || (tpl && pkgOk(tpl.pkg));
        if (!pkg) { view.innerHTML = note("Paket undangan belum ditentukan", "Buat undangan baru melalui Pilih Paket.", '<a class="btn" href="/paket">Pilih Paket</a>'); return; }
        var caps = (tpl && tpl.caps) || {};
        loadAvatarOpts(inv.template_id, inv.theme_key).then(function (ao) { shell({ av: { options: ao || [] }, pkg: pkg, cat: CATN[inv.category] ? inv.category : "other", date: inv.event_date || "", c: fullContent(pkg, caps, inv.content), tpl: tpl, caps: caps, inv: inv, plan: z[1].filter(function (p) { return p.id === pkg; })[0] }, q.get("admin") === "1" ? "admin" : "own"); });
      });
    }, function () { view.innerHTML = note("Tidak bisa terhubung", "Periksa koneksi internet Anda lalu muat ulang halaman."); });
  }

  /* ================= 7. PUBLIKASI: ringkasan pesanan & checkout ================= */
  function missingList(x) {
    var c = x.c, m = [];
    if (!(c.names.a || "").trim()) m.push("Nama acara");
    if ((x.cat === "wedding" || x.cat === "engagement") && !(c.names.b || "").trim()) m.push("Nama pasangan");
    if (!x.date) m.push("Tanggal acara"); if (!c.event.start) m.push("Jam mulai"); if (!(c.event.venue || "").trim()) m.push("Nama lokasi"); if (!c.photos.cover) m.push("Foto sampul");
    extraChecks(x.pkg, c).forEach(function (e) { if (!e[1]) m.push(e[0] === "Area venue" ? "Minimal satu area venue" : e[0] === "Avatar tamu" ? "Minimal satu pilihan avatar tamu" : e[0]); });
    if (x.plan && c.photos.gallery.length > x.plan.gallery_limit) m.push("Galeri maksimal " + x.plan.gallery_limit + " foto untuk paket ini");
    return m;
  }
  function missingHtml(m, inv) { return '<ul class="miss">' + m.map(function (l) { return '<li><a href="/editor?id=' + encodeURIComponent(inv.id) + "#s-" + secOf(l) + '">' + esc(l) + "</a></li>"; }).join("") + "</ul>"; }
  function openCheckout(x) {
    var miss = missingList(x), inv = x.inv, p = x.plan;
    if (miss.length) { dlg('<h2>Lengkapi data undangan</h2><p class="sub">Data berikut wajib diisi sebelum Anda dapat lanjut ke checkout.</p>' + missingHtml(miss, inv) + '<div class="acts"><button class="btn o" type="button" data-x>Tutup</button><a class="btn" href="/editor?id=' + encodeURIComponent(inv.id) + '">Lengkapi di editor</a></div>'); return; }
    if (!p) { dlg('<h2>Ringkasan pesanan</h2><p class="sub">Data paket belum dapat dimuat. Muat ulang halaman lalu coba lagi.</p><div class="acts"><button class="btn o" type="button" data-x>Tutup</button></div>'); return; }
    var e = dlg('<h2>Checkout</h2><p class="sub">Periksa pesanan Anda sebelum membayar. Undangan belum dipublikasikan dan baru aktif setelah pembayaran kami verifikasi.</p><div class="ord"><span class="pkchip"><i>' + PK[x.pkg].icon + "</i>Paket " + PK[x.pkg].name + "</span><b>" + PK[x.pkg].kind + "</b><ul>" + PK[x.pkg].feats.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul></div>" +
      '<dl class="sum"><div><dt>Undangan</dt><dd>' + esc(inv.title) + "</dd></div><div><dt>Template</dt><dd>" + esc(x.tpl ? x.tpl.name : inv.template_id) + "</dd></div><div><dt>Link undangan</dt><dd>nusamora.com/" + esc(inv.slug) + "</dd></div><div><dt>Masa aktif</dt><dd>" + p.duration_days + " hari, hingga " + esc(fdate(Date.now() + p.duration_days * 864e5)) + "</dd></div><div><dt>Harga paket</dt><dd>" + rp(p.base_price || p.price) + '</dd></div>' + (p.base_price && p.base_price > p.price ? "<div><dt>Promo " + esc(p.discount ? p.discount.name : "") + "</dt><dd>-" + rp(p.base_price - p.price) + "</dd></div>" : "") + '<div class="tot"><dt>Total</dt><dd>' + rp(p.price) + '</dd></div></dl><p class="fine">' + (MANUAL_PAY ? "Harga final dihitung server saat pesanan dibuat. Anda akan diarahkan ke halaman pembayaran berisi rekening tujuan dan nominal transfer. Undangan aktif setelah pembayaran kami verifikasi." : "Harga final dihitung server saat pembayaran dibuat. Pembayaran diproses aman oleh Midtrans.") + '</p><div class="err" id="pe" role="alert"></div><div class="acts"><button class="btn o" type="button" data-x>Kembali ke preview</button><button class="btn" type="button" id="pay-go">' + (MANUAL_PAY ? "Lanjut ke pembayaran" : "Bayar " + rp(p.price)) + "</button></div>", "wide");
    $("#pay-go", e).addEventListener("click", function () {
      var b = this, er = $("#pe", e); b.disabled = true; b.innerHTML = '<i class="spin"></i> Menyiapkan pembayaran...'; er.textContent = "";
      if (MANUAL_PAY) {
        sb.rpc("request_manual_payment", { p_invitation: inv.id, p_plan: x.pkg }).then(function (r) {
          var o = r.data || {}, m = r.error ? { message: "Pesanan belum dapat dibuat. Coba lagi." } : o;
          if (!r.error && o.ok) { location.href = "/pembayaran?order_id=" + encodeURIComponent(o.order_id); return; }   /* rekening + unggah bukti ada di halaman pembayaran */
          b.disabled = false; b.innerHTML = "Lanjut ke pembayaran";
          if (m.error === "data_belum_lengkap" && m.missing) { e.innerHTML = '<h2>Lengkapi data undangan</h2><p class="sub">Data berikut wajib diisi.</p>' + missingHtml(m.missing, inv) + '<div class="acts"><button class="btn o" type="button" data-x>Tutup</button><a class="btn" href="/editor?id=' + encodeURIComponent(inv.id) + '">Lengkapi di editor</a></div>'; return; }
          if (m.error === "sudah_aktif") { er.innerHTML = 'Undangan ini sudah aktif. <a href="/akun#undangan">Buka dashboard</a>'; return; }
          if (m.error === "pembayaran_midtrans_berjalan") { er.textContent = "Masih ada pembayaran lama yang berjalan untuk undangan ini. Batalkan dulu dari editor, lalu pesan lagi."; return; }
          er.textContent = { akun_ditangguhkan: "Akun Anda sedang ditangguhkan. Hubungi NusaMora.", tidak_dapat_dipublikasi: "Undangan ini tidak dapat dipublikasikan.", paket_tidak_valid: "Paket tidak tersedia.", tidak_ditemukan: "Undangan tidak ditemukan." }[m.error] || m.message || "Terjadi kendala. Coba lagi.";
        });
        return;
      }
      checkout({ invitation_id: inv.id, plan_id: x.pkg }).then(function (r) {
        if (r.data) { location.href = r.data.redirect_url; return; }
        b.disabled = false; b.textContent = "Bayar " + rp(p.price); var m = r.err || {};
        if (m.error === "data_belum_lengkap" && m.missing) { e.innerHTML = '<h2>Lengkapi data undangan</h2><p class="sub">Data berikut wajib diisi.</p>' + missingHtml(m.missing, inv) + '<div class="acts"><button class="btn o" type="button" data-x>Tutup</button><a class="btn" href="/editor?id=' + encodeURIComponent(inv.id) + '">Lengkapi di editor</a></div>'; return; }
        if (m.error === "sudah_aktif") { er.innerHTML = esc(m.message) + ' <a href="/akun#undangan">Buka dashboard</a>'; return; }
        er.textContent = m.message || "Terjadi kendala. Coba lagi.";
      });
    });
  }

  /* ================= PUBLIKASI & PEMBAYARAN ================= */
  /* Pembayaran manual via WhatsApp (sementara, selama review payment gateway). Aktif bila NM_CONFIG.PAYMENT_WHATSAPP berisi
     nomor 62xxxxxxxx (diisi dari env build NEXT_PUBLIC_PAYMENT_WHATSAPP). Pesanan & harga tetap dibuat server
     (request_manual_payment); status lunas hanya diubah admin setelah dana masuk. WhatsApp hanya saluran kontak. */
  var WA_PAY = String(C.PAYMENT_WHATSAPP || "").replace(/\D/g, ""), MANUAL_PAY = /^62\d{8,13}$/.test(WA_PAY);
  function waPayLink(o) {
    var t = "Halo NusaMora, saya ingin menyelesaikan pembayaran undangan.\n\nNo. pesanan: " + o.order_id + "\nUndangan: " + (o.title || "-") + (o.slug ? " (nusamora.com/" + o.slug + ")" : "") +
      "\nPaket: " + (o.plan_name || o.plan_id || "-") + (o.unique_code ? "\nTotal tagihan: " + rp(o.amount) + "\nNominal transfer: " + rp(o.transfer_amount) + " (kode unik " + rp(o.unique_code) + " sudah dipotong dari tagihan)" : "\nTotal: " + rp(o.amount)) + "\n\nMohon info rekening/cara pembayarannya. Terima kasih.";
    return "https://wa.me/" + WA_PAY + "?text=" + encodeURIComponent(t);
  }
  /* Kode unik (dari request_manual_payment / my_manual_payment): nominal transfer = tagihan - kode, supaya pembayaran mudah dikenali. */
  function transferRows(o) {
    if (!o || !o.unique_code) return "";
    return '<dl class="sum"><div><dt>Total tagihan</dt><dd>' + rp(o.amount) + "</dd></div><div><dt>Kode unik (potongan)</dt><dd>-" + rp(o.unique_code) + '</dd></div><div class="tot"><dt>Nominal transfer</dt><dd>' + rp(o.transfer_amount) + "</dd></div></dl>" +
      '<p class="fine"><b>Transfer tepat ' + rp(o.transfer_amount) + "</b> (bukan " + rp(o.amount) + "), jangan dibulatkan. Kode unik " + rp(o.unique_code) + " sudah menjadi potongan dari tagihan, jadi Anda tidak membayar lebih dan pembayaran Anda bisa kami kenali.</p>";
  }
  var EXP = { "2d": "Undangan digital 2D", "3d": "Undangan 3D cinematic", "live": "Undangan 3D + Live Guest" };
  function fdate(x, long) { if (!x) return "-"; var dt = new Date(x); return isNaN(dt) ? "-" : dt.toLocaleDateString("id-ID", long ? { weekday: "long", day: "numeric", month: "long", year: "numeric" } : { day: "numeric", month: "long", year: "numeric" }); }
  function copyText(t, btn) { var done = function () { if (btn) { var o = btn.textContent; btn.textContent = "Tersalin"; setTimeout(function () { btn.textContent = o; }, 1800); } }; try { navigator.clipboard.writeText(t).then(done, function () { toast("Salin manual: " + t); }); } catch (e) { toast("Salin manual: " + t); } }
  function banner(inv, locked) {
    var url = inv.public_url || ("https://nusamora.com/" + (inv.slug || ""));
    if (inv.status === "aktif") return '<div class="bn ok"><div><b>Undangan sudah dipublikasikan</b><span>Aktif hingga ' + esc(fdate(inv.expires_at)) + ". Perubahan pada isi undangan langsung tersimpan.</span><code>" + esc(url.replace(/^https?:\/\//, "")) + '</code></div><button class="btn o sm" type="button" id="bn-copy" data-u="' + esc(url) + '">Salin link</button></div>';
    if (inv.status === "menunggu_pembayaran") return '<div class="bn warn"><div><b>Menunggu Pembayaran</b><span>Isi undangan dikunci selama pembayaran berjalan. Selesaikan pembayaran, atau batalkan untuk mengubah data atau mengganti paket.</span></div><button class="btn o sm" type="button" id="bn-cancel">Batalkan pembayaran</button></div>';
    if (locked) return '<div class="note" style="margin-bottom:16px">Undangan ini tidak dapat diubah saat ini.</div>';
    return "";
  }
  function dlg(html, cls) {
    var old = d.getElementById("fdlg"); if (old) old.remove();
    var e = d.createElement("dialog"); e.id = "fdlg"; e.className = "fdlg " + (cls || ""); e.innerHTML = html; d.body.appendChild(e);
    e.addEventListener("click", function (ev) { if (ev.target === e || ev.target.closest("[data-x]")) e.close(); });
    e.addEventListener("close", function () { e.remove(); });
    if (typeof e.showModal === "function") e.showModal(); else e.setAttribute("open", "");
    return e;
  }
  function fnError(err) {
    if (!err) return Promise.resolve({ message: "Terjadi kendala. Coba lagi." });
    var ctx = err.context; if (ctx && typeof ctx.json === "function") return ctx.json().then(function (j) { return j || {}; }, function () { return { message: "Terjadi kendala. Coba lagi." }; });
    return Promise.resolve({ message: /fetch|network|relay|Failed/i.test(err.message || "") ? "Layanan pembayaran belum dapat dihubungi. Periksa koneksi internet atau hubungi NusaMora." : "Terjadi kendala. Coba lagi." });
  }
  function checkout(body) {
    return sb.functions.invoke("midtrans-checkout", { body: body }).then(function (r) { if (r.error) return fnError(r.error).then(function (e) { return { err: e }; }); if (r.data && r.data.redirect_url) return { data: r.data }; return { err: { message: "Respons pembayaran tidak valid." } }; }, function () { return { err: { message: "Layanan pembayaran belum dapat dihubungi." } }; });
  }
  function goPayNow(inv) {
    sb.from("payments").select("order_id,redirect_url,status").eq("invitation_id", inv.id).eq("status", "pending").maybeSingle().then(function (r) {
      if (r.data && r.data.redirect_url) { location.href = r.data.redirect_url; return; }
      if (r.data && r.data.order_id) { location.href = "/pembayaran?order_id=" + encodeURIComponent(r.data.order_id); return; }
      toast("Data pembayaran tidak ditemukan. Batalkan lalu lanjut ke checkout ulang.", "bad");
    });
  }
  function cancelPay(inv, btn) {
    btn.disabled = true; btn.textContent = "Membatalkan...";
    sb.from("payments").select("order_id").eq("invitation_id", inv.id).eq("status", "pending").maybeSingle().then(function (r) {
      if (!r.data) { location.reload(); return; }
      return sb.functions.invoke("midtrans-checkout", { body: { action: "cancel", order_id: r.data.order_id } }).then(function (x) { if (x.error) { btn.disabled = false; btn.textContent = "Batalkan pembayaran"; toast("Gagal membatalkan. Coba lagi.", "bad"); return; } location.reload(); });
    });
  }
  /* ================= HALAMAN HASIL PEMBAYARAN ================= */
  function pageBayar() {
    var order = new URLSearchParams(location.search).get("order_id") || "";
    if (!/^[A-Za-z0-9_-]{6,50}$/.test(order)) { view.innerHTML = note("Pembayaran tidak ditemukan", "Buka hasil pembayaran dari dashboard Anda.", '<a class="btn" href="/akun#undangan">Ke Dashboard</a>'); return; }
    var tries = 0, stop = false, synced = 0;
    function shell(inner) { view.innerHTML = '<div class="fw narrow"><div class="card payres" aria-live="polite">' + inner + "</div></div>"; }
    function icon(k) { return '<span class="pri ' + k + '" aria-hidden="true">' + ({ ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', wait: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>', bad: '<svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>' }[k]) + "</span>"; }
    function rows(p) { return '<dl class="sum"><div><dt>Invoice</dt><dd>' + esc(p.invoice_number || "-") + "</dd></div><div><dt>Paket</dt><dd>" + esc(p.plan_name) + " &middot; " + esc(EXP[p.experience] || "") + "</dd></div><div><dt>Total</dt><dd>" + rp(p.amount) + "</dd></div></dl>"; }
    function render(p) {
      var inv = p.invitation || {}, url = inv.public_url || "";
      if (p.status === "paid") {
        stop = true; shell(icon("ok") + '<h1>Pembayaran berhasil</h1><p class="sub">Undangan Anda sudah dipublikasikan.</p>' + rows(p) +
          '<dl class="sum"><div><dt>Status</dt><dd>Published</dd></div><div><dt>Aktif sejak</dt><dd>' + esc(fdate(inv.published_at)) + "</dd></div><div><dt>Aktif hingga</dt><dd>" + esc(fdate(inv.expires_at)) + "</dd></div></dl>" +
          (inv.status === "aktif" ? '<div class="urlb"><code>' + esc(url.replace(/^https?:\/\//, "")) + '</code><button class="btn o sm" type="button" id="cpy" data-u="' + esc(url) + '">Salin link</button></div>' : '<p class="note">Pembayaran Anda diterima dan sedang ditinjau tim kami karena ada transaksi lain pada undangan ini.</p>') +
          '<div class="acts"><a class="btn o" href="/editor?id=' + encodeURIComponent(inv.id) + '">Buka editor</a><a class="btn" href="/akun#undangan">Ke Dashboard</a></div>');
        var c = $("#cpy"); if (c) c.onclick = function () { copyText(c.dataset.u, c); }; return;
      }
      if (p.status === "pending") {
        if (!p.redirect_url && MANUAL_PAY) {
          stop = true;
          var drawManual = function (mi) {
            var q = { order_id: p.order_id, title: inv.title, slug: inv.slug, plan_name: p.plan_name, amount: p.amount, unique_code: mi && mi.unique_code, transfer_amount: mi && mi.transfer_amount };
            var acc = mi && mi.account, claimed = !!(mi && mi.claimed_at), until = (mi && mi.expires_at) || p.expires_at;
            var dl = function (x) { return esc(fdate(x)) + " " + esc(new Date(x).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })); };
            var wa = '<a class="btn o" target="_blank" rel="noopener noreferrer" href="' + esc(waPayLink(q)) + '">' + (acc ? "Butuh bantuan? WhatsApp" : "Bayar via WhatsApp") + "</a>";
            var info = '<dl class="sum"><div><dt>Invoice</dt><dd>' + esc(p.invoice_number || "-") + "</dd></div><div><dt>Paket</dt><dd>" + esc(p.plan_name) + " &middot; " + esc(EXP[p.experience] || "") + "</dd></div><div><dt>No. pesanan</dt><dd>" + esc(p.order_id) + "</dd></div></dl>";
            var nominal = q.unique_code ? q.transfer_amount : p.amount;
            if (!acc) {   /* rekening belum diisi admin (atau fungsi belum ada): cadangan lewat WhatsApp */
              shell(icon("wait") + '<h1>Menunggu Pembayaran</h1><p class="sub">Selesaikan pembayaran lewat WhatsApp resmi NusaMora dan kabari kami setelah transfer (bukti transfer boleh dilampirkan). Undangan aktif setelah dana kami terima dan diverifikasi; muat ulang halaman ini untuk melihat status terbaru.</p>' + (q.unique_code ? "" : rows(p)) +
                (q.unique_code ? info : '<dl class="sum"><div><dt>No. pesanan</dt><dd>' + esc(p.order_id) + "</dd></div></dl>") + transferRows(q) + '<p class="fine">Batas pembayaran: ' + dl(until) + "</p>" +
                '<div class="acts">' + wa + '<button class="btn o" type="button" id="chk">Periksa status</button><button class="btn o" type="button" id="cnl">Batalkan pesanan</button></div>');
            } else if (claimed) {
              shell(icon("wait") + '<h1>Menunggu Verifikasi</h1><p class="sub">Bukti transfer Anda sudah kami terima. Kami mencocokkannya dengan mutasi rekening; undangan aktif setelah dana terverifikasi. Batas verifikasi: ' + dl(until) + ".</p>" + info +
                '<dl class="sum"><div class="tot"><dt>Nominal transfer</dt><dd>' + rp(nominal) + '</dd></div></dl><details class="rep"><summary>Ganti bukti transfer</summary><div class="proof"><input type="file" id="pf" accept="image/png,image/jpeg,image/webp" aria-label="Pilih bukti transfer baru"><img id="pp" class="pp" alt="Pratinjau bukti transfer" hidden><div class="err" id="pe" role="alert"></div><button class="btn o" id="paid" type="button" disabled>Kirim bukti baru</button></div></details>' +
                '<div class="acts"><button class="btn o" type="button" id="chk">Periksa status</button>' + wa + "</div>");
            } else {
              shell(icon("wait") + '<h1>Menunggu Pembayaran</h1><p class="sub">Transfer ke rekening di bawah, lalu unggah bukti transfer dan tekan "Saya sudah bayar".</p>' + info +
                '<h2 class="acct-h">Transfer ke</h2><dl class="sum acct"><div><dt>Bank</dt><dd>' + esc(acc.bank) + '</dd></div><div><dt>No. rekening</dt><dd><b>' + esc(acc.number) + '</b> <button class="btn o sm" type="button" data-cp="' + esc(String(acc.number).replace(/\D/g, "")) + '">Salin</button></dd></div><div><dt>Atas nama</dt><dd>' + esc(acc.holder) + '</dd></div><div class="tot"><dt>Nominal transfer</dt><dd>' + rp(nominal) + ' <button class="btn o sm" type="button" data-cp="' + esc(String(nominal)) + '">Salin</button></dd></div></dl>' +
                (acc.note ? '<p class="fine">' + esc(acc.note) + "</p>" : "") + transferRows(q) +
                '<h2 class="acct-h">Bukti transfer <small>(wajib)</small></h2><div class="proof"><input type="file" id="pf" accept="image/png,image/jpeg,image/webp" aria-label="Pilih bukti transfer"><img id="pp" class="pp" alt="Pratinjau bukti transfer" hidden><div class="err" id="pe" role="alert"></div><p class="fine">Foto atau tangkapan layar bukti transfer (PNG, JPG, WebP). Setelah Anda menekan tombol, batas pembayaran diperpanjang menjadi 48 jam agar kami sempat mencocokkan dengan mutasi rekening.</p></div>' +
                '<div class="acts"><button class="btn" type="button" id="paid" disabled>Saya sudah bayar</button><button class="btn o" type="button" id="chk">Periksa status</button><button class="btn o" type="button" id="cnl">Batalkan pesanan</button></div><p class="fine">Batas pembayaran: ' + dl(until) + ". Transfer tepat sesuai nominal di atas.</p><div class=\"acts\">" + wa + "</div>");
            }
            var chk = $("#chk"); if (chk) chk.onclick = function () { this.disabled = true; this.textContent = "Memeriksa..."; load(); };
            var cnl = $("#cnl"); if (cnl) cnl.onclick = function () { var b = this; if (!confirm("Batalkan pesanan ini? Jangan batalkan bila Anda sudah transfer.")) return; b.disabled = true; b.textContent = "Membatalkan..."; sb.functions.invoke("midtrans-checkout", { body: { action: "cancel", order_id: order } }).then(function () { load(); }); };
            Array.prototype.slice.call(d.querySelectorAll("[data-cp]")).forEach(function (b) { b.onclick = function () { copyText(b.dataset.cp, b); }; });
            var pf = $("#pf"), pp = $("#pp"), pe = $("#pe"), pb = $("#paid");
            if (pf && pb) {
              pf.onchange = function () {
                var f = pf.files[0]; pe.textContent = ""; pb.disabled = true; pp.hidden = true;
                if (!f) return;
                if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { pe.textContent = "Format tidak didukung. Pilih foto PNG, JPG, atau WebP."; pf.value = ""; return; }
                if (f.size > 15 * 1048576) { pe.textContent = "Ukuran berkas maksimal 15 MB."; pf.value = ""; return; }
                pp.src = URL.createObjectURL(f); pp.hidden = false; pb.disabled = false;
              };
              pb.onclick = function () {
                var f = pf.files[0], lbl = pb.textContent; if (!f) { pe.textContent = "Pilih bukti transfer dulu."; return; }
                pb.disabled = true; pf.disabled = true; pb.innerHTML = '<i class="spin"></i> Mengirim bukti...'; pe.textContent = "";
                sendProof(f).then(function () { toast("Bukti diterima. Pesanan menunggu verifikasi.", "ok"); load(); }, function (e) { pe.textContent = proofMsg(e); pb.disabled = false; pf.disabled = false; pb.textContent = lbl; });
              };
            }
          };
          /* Unggah bukti (WAJIB) lalu klaim "Sudah bayar". Tiap tahap punya pesan sendiri supaya alasan gagal selalu terlihat (proses/unggah/simpan). */
          var proofBlob = function (file) {
            return new Promise(function (res, rej) {
              var img = new Image(), u = URL.createObjectURL(file);
              img.onload = function () {
                var m = 1600, k = Math.min(1, m / Math.max(img.width, img.height)), c = d.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
                var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
                c.toBlob(function (b) { if (b) res(b); else rej({ stage: "proses", msg: "Gambar tidak bisa diproses. Coba berkas lain." }); }, "image/jpeg", 0.85);
              };
              img.onerror = function () { URL.revokeObjectURL(u); rej({ stage: "proses", msg: "Berkas tidak bisa dibaca sebagai gambar. Pilih foto PNG, JPG, atau WebP." }); };
              img.src = u;
            });
          };
          var sendProof = function (file) {
            var path = "";
            return proofBlob(file).then(function (blob) {
              if (blob.size > 2 * 1048576) throw { stage: "proses", msg: "Gambar masih lebih dari 2 MB setelah dikecilkan. Pakai tangkapan layar yang lebih kecil." };
              return sb.auth.getUser().then(function (u) {
                var id = u && u.data && u.data.user && u.data.user.id; if (!id) throw { stage: "unggah", msg: "Sesi berakhir. Muat ulang halaman lalu masuk lagi." };
                path = id + "/" + p.order_id + "/" + Date.now() + ".jpg";
                return sb.storage.from("payment-proofs").upload(path, blob, { contentType: "image/jpeg", upsert: false }).then(null, function (x) { throw { stage: "unggah", e: x }; });
              });
            }).then(function (up) {
              if (up && up.error) throw { stage: "unggah", e: up.error };
              return sb.rpc("claim_manual_payment", { p_order: p.order_id, p_proof: path }).then(null, function (x) { throw { stage: "simpan", e: x }; });
            }).then(function (r) {
              if (r.error) throw { stage: "simpan", e: r.error };
              if (!r.data || !r.data.ok) throw { stage: "simpan", code: (r.data || {}).error || "tidak_dikenal" };
              if (r.data.old_proof) sb.storage.from("payment-proofs").remove([r.data.old_proof]);   /* bukti lama yang tidak terpakai; gagal pun tidak masalah */
              return r.data;
            }).then(null, function (e) { if (path && e && e.stage === "simpan") sb.storage.from("payment-proofs").remove([path]); throw e; });
          };
          var proofMsg = function (e) {
            if (e && e.msg) return e.msg;
            var x = (e && e.e) || {}, m = String(x.message || ""), c = x.statusCode || x.code || x.status || "", tail = (c ? " (kode: " + c + ")" : "");
            if (e && e.stage === "unggah") {
              if (/row-level security|violates|unauthorized|forbidden|403/i.test(m + c)) return "Unggah bukti ditolak: pesanan ini tidak menerima bukti lagi (kedaluwarsa, dibatalkan, atau sudah lunas). Muat ulang halaman." + tail;
              if (/exceed|too large|payload|size|413/i.test(m + c)) return "Berkas terlalu besar. Maksimal 2 MB." + tail;
              if (/mime|type|415|not supported/i.test(m + c)) return "Format berkas tidak didukung. Pakai PNG, JPG, atau WebP." + tail;
              if (/fetch|network|failed to fetch|timeout/i.test(m)) return "Tidak bisa terhubung saat mengunggah. Periksa internet lalu coba lagi.";
              return "Gagal mengunggah bukti" + (m ? ": " + m : "") + tail;
            }
            var CODE = { bukti_wajib: "Pilih bukti transfer dulu.", bukti_belum_terunggah: "Bukti belum terunggah. Coba kirim lagi.", bukti_tidak_valid: "Bukti tidak valid. Coba kirim lagi.", status_bukan_menunggu: "Pesanan ini sudah tidak menunggu pembayaran (kedaluwarsa, dibatalkan, atau sudah lunas). Muat ulang halaman.", tidak_ditemukan: "Pesanan tidak ditemukan." };
            if (e && e.code) return CODE[e.code] || ("Gagal mencatat 'sudah bayar' (kode: " + e.code + ").");
            if (/fetch|network|failed to fetch|timeout/i.test(m)) return "Tidak bisa terhubung saat mencatat pembayaran. Periksa internet lalu coba lagi.";
            return "Gagal mencatat 'sudah bayar'" + (m ? ": " + m : "") + tail;
          };
          /* data rekening + status klaim dari my_manual_payment; bila fungsinya belum ada (migrasi belum dijalankan) tampil cadangan WhatsApp */
          Promise.resolve(sb.rpc("my_manual_payment", { p_order: order })).then(function (r) { drawManual(r && !r.error && r.data && !r.data.error ? r.data : null); }, function () { drawManual(null); });
          return;
        }
        shell(icon("wait") + '<h1>Menunggu Pembayaran</h1><p class="sub">Kami menunggu konfirmasi dari Midtrans. Halaman ini diperbarui otomatis. Jika Anda sudah membayar, status berubah dalam beberapa saat.</p>' + rows(p) + '<p class="fine">Batas pembayaran: ' + esc(fdate(p.expires_at)) + " " + esc(new Date(p.expires_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })) + '</p><div class="acts">' + (p.redirect_url ? '<a class="btn" href="' + esc(p.redirect_url) + '">Lanjutkan pembayaran</a>' : "") + '<button class="btn o" type="button" id="chk">Periksa status</button><button class="btn o" type="button" id="cnl">Batalkan pembayaran</button></div>');
        $("#chk").onclick = function () { this.disabled = true; this.textContent = "Memeriksa..."; tries = 0; stop = false; syncThenLoad(true); };
        $("#cnl").onclick = function () { var b = this; b.disabled = true; b.textContent = "Membatalkan..."; sb.functions.invoke("midtrans-checkout", { body: { action: "cancel", order_id: order } }).then(function () { load(); }); }; return;
      }
      stop = true; var T = { failed: ["Pembayaran gagal", "Pembayaran tidak dapat diproses. Anda dapat mencoba lagi, tidak akan dibuat undangan baru."], cancelled: ["Pembayaran dibatalkan", "Pembayaran dibatalkan. Anda dapat mencoba lagi kapan saja, data undangan Anda tetap tersimpan."], expired: ["Pembayaran kedaluwarsa", "Batas waktu pembayaran telah habis. Anda dapat membuat pembayaran baru, data undangan Anda tetap tersimpan."], refunded: ["Pembayaran dikembalikan", "Dana untuk transaksi ini telah dikembalikan. Undangan dinonaktifkan."] }[p.status] || ["Status tidak dikenal", ""];
      shell(icon("bad") + "<h1>" + T[0] + '</h1><p class="sub">' + T[1] + "</p>" + rows(p) + '<div class="acts"><a class="btn o" href="/akun#undangan">Ke Dashboard</a>' + (p.status !== "refunded" ? '<a class="btn" href="/editor?id=' + encodeURIComponent(inv.id) + '&publish=1">Coba bayar lagi</a>' : "") + "</div>");
    }
    function load() {
      sb.rpc("my_payment", { p_order: order }).then(function (r) {
        if (r.error || !r.data || r.data.error) { stop = true; shell(icon("bad") + '<h1>Pembayaran tidak ditemukan</h1><p class="sub">Pembayaran ini tidak ada atau bukan milik akun Anda.</p><div class="acts"><a class="btn" href="/akun#undangan">Ke Dashboard</a></div>'); return; }
        render(r.data);
        if (r.data.status === "pending" && !stop) { tries++; if (tries <= 20) setTimeout(function () { if (!stop) syncThenLoad(tries % 4 === 0); }, 3500); else { stop = true; } }
      }, function () { shell(icon("bad") + '<h1>Tidak bisa terhubung</h1><p class="sub">Periksa koneksi internet lalu muat ulang halaman.</p>'); });
    }
    // status resmi selalu diverifikasi server ke Midtrans (webhook tetap sumber utama); frontend hanya membaca hasilnya
    function syncThenLoad(force) { if (!force || MANUAL_PAY) return load(); synced++; sb.functions.invoke("midtrans-sync", { body: { order_id: order } }).then(load, load); }
    shell('<div class="sk h4"></div>'); syncThenLoad(true);
  }

  /* ================= start ================= */
  var PAGES = { paket: pagePaket, template: pageTemplate, buat: pageBuat, editor: pageEditor, preview: pagePreview, pembayaran: pageBayar };
  function go() { (PAGES[PAGE] || pagePaket)(); }
  if (!sb) { view.innerHTML = note("Sistem belum dikonfigurasi", "Isi SUPABASE_URL dan SUPABASE_ANON_KEY di assets/config.js."); return; }
  var isDemo = PAGE === "preview" && !!new URLSearchParams(location.search).get("demo");     // contoh template: terbuka tanpa login
  var isPublic = PAGE === "template";     // katalog template per paket: terbuka tanpa login (hanya baca; login diminta saat memakai template)
  sb.auth.getSession().then(function (r) {
    var s = r.data && r.data.session;
    if (!s) {
      if (isPublic) { var hr = $(".fh-r"); if (hr) hr.innerHTML = '<a class="btn o sm" href="/masuk?next=' + encodeURIComponent(nextUrl()) + '">Masuk</a>'; go(); return; }
      if (isDemo) { go(); return; } location.replace("/masuk?next=" + encodeURIComponent(nextUrl())); return;
    }
    U = s.user; $("#chip-i").textContent = (U.email || "?").charAt(0).toUpperCase();
    return sb.from("profiles").select("status").eq("id", U.id).maybeSingle().then(function (x) {
      if (x && x.data && x.data.status === "suspended") { view.innerHTML = note("Akun ditangguhkan", "Akun Anda sedang ditangguhkan. Hubungi tim NusaMora untuk bantuan."); return; }
      go();
    }, go);
  }, function () { view.innerHTML = note("Tidak bisa terhubung", "Periksa koneksi internet Anda lalu muat ulang."); });
  sb.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_OUT" && !isDemo && !isPublic) location.replace("/masuk"); });
})();