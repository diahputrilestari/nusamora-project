/* NusaMora Account & Security Center: dipakai bersama oleh dashboard pelanggan (#profil) dan halaman keamanan admin (/staff/keamanan).
   Semua perubahan lewat Supabase Auth / RLS yang ada:
   - Nama & WhatsApp   -> tabel profiles (RLS: baris sendiri).
   - Ganti password    -> password lama diverifikasi dengan klien sementara (tidak mengganti sesi), lalu auth.updateUser (pelanggan)
                          atau Edge Function admin-password (admin, kebijakan lebih ketat). Password TIDAK disimpan di database aplikasi.
   - Ganti email       -> auth.updateUser({ email }); Supabase mengirim tautan konfirmasi. Email berubah hanya setelah dikonfirmasi.
   - Preferensi notif  -> tabel notif_preferences (backend/account-security-center.sql). Bila tabel belum ada di server, bagian
                          ini menampilkan keterangan, BUKAN tombol palsu.
   Pemakaian: NMAccount.mount(hostEl, { sb, user, profile, mode: "customer" | "admin", roleLabel, toast, onProfile, hints, setPassword, extraSecurity }) */
(function () {
  "use strict";
  var d = document;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function normWa(v) { v = String(v || "").replace(/[\s\-().]/g, ""); if (!v) return ""; if (v[0] === "+") return v; if (v[0] === "0") return "+62" + v.slice(1); if (v.indexOf("62") === 0) return "+" + v; return v; }
  function maskWa(v) { v = String(v || ""); return v.length > 7 ? v.slice(0, 5) + "••••" + v.slice(-3) : v; }
  function dateId(s) { var x = new Date(s); return isNaN(x) ? "" : x.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }); }
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var IC = {
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4 3.8-6 8-6s7.4 2 8 6"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A9.7 9.7 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.6C3.8 8.3 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.2-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    camera: '<path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>', shield: '<path d="M12 3l8 3v6c0 4.5-3.2 8.2-8 9-4.8-.8-8-4.5-8-9V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>'
  };
  function ico(n) { return '<svg class="ac-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[n] || "") + "</svg>"; }

  /* ---- aturan password ---- */
  var COMMON = /password|passw0rd|qwerty|123456|admin|letmein|welcome|iloveyou|abc123|nusamora/i;
  var HINTS_CUSTOMER = [
    ["Minimal 8 karakter", function (p) { return p.length >= 8; }, true],
    ["Campuran huruf dan angka", function (p) { return /[a-z]/i.test(p) && /\d/.test(p); }, true],
    ["Tanpa kata umum (mis. password, 123456)", function (p) { return !COMMON.test(p); }, false]
  ];
  function classes(p) { return [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(function (r) { return r.test(p); }).length; }
  function strength(p, hints) {
    if (!p) return { n: 0, t: "" };
    var req = hints.filter(function (h) { return h[2]; }).every(function (h) { return h[1](p); });
    var c = classes(p), s = (p.length >= 8) + (p.length >= 12) + (p.length >= 16) + (c >= 3) + (c >= 4);
    if (!req || s <= 1) return { n: 1, t: "Lemah" };
    if (s === 2) return { n: 2, t: "Cukup" };
    if (s === 3) return { n: 3, t: "Kuat" };
    return { n: 4, t: "Sangat kuat" };
  }

  /* blur karena fokus pindah ke tombol (mis. Simpan/ikon mata): jangan munculkan galat baru, tata letak yang bergeser membuat klik meleset */
  function toBtn(e) { var t = e && e.relatedTarget; return !!(t && t.tagName === "BUTTON"); }

  function mount(host, o) {
    var sb = o.sb, mode = o.mode === "admin" ? "admin" : "customer", C = window.NM_CONFIG || {};
    var SITE = (C.SITE_URL || location.origin).replace(/\/$/, "");
    var user = o.user || {}, profile = o.profile || {};
    var hints = o.hints || HINTS_CUSTOMER;
    var toast = o.toast || function () { };
    var base = { name: profile.full_name || "", wa: profile.whatsapp || "" };
    var prefs = { state: "loading", vals: null, saved: null };
    var av = { state: "loading", path: "", url: "" };
    var $ = function (s) { return host.querySelector(s); };

    function verified() { return !!user.email_confirmed_at; }
    function displayName() { return profile.full_name || (user.email ? String(user.email).split("@")[0] : "Akun"); }

    /* ---------------- kerangka ---------------- */
    function frame() {
      host.innerHTML =
        '<div class="ac" data-mode="' + mode + '">' +
        '<div class="ac-top"><h1>Akun &amp; Keamanan</h1><p class="sub">Kelola profil, keamanan akun, dan preferensi notifikasi Anda.</p></div>' +
        '<section class="ac-hero" id="ac-hero" aria-label="Ringkasan akun"></section><input type="file" id="av-file" accept="image/jpeg,image/png,image/webp" hidden>' +
        '<nav class="ac-nav" aria-label="Bagian pengaturan akun"><button type="button" data-go="ac-s-profil">' + ico("user") + 'Informasi Profil</button><button type="button" data-go="ac-s-aman">' + ico("shield") + 'Keamanan Akun</button><button type="button" data-go="ac-s-notif">' + ico("bell") + 'Preferensi Notifikasi</button></nav>' +
        '<section class="ac-sec" id="ac-s-profil" aria-labelledby="ac-h-profil"><div class="ac-sec-h"><span class="ac-sec-i">' + ico("user") + '</span><div><h2 id="ac-h-profil">Informasi Profil</h2><p>Data yang kami pakai untuk akun dan komunikasi dengan Anda.</p></div></div><div id="ac-profil"></div></section>' +
        '<section class="ac-sec" id="ac-s-aman" aria-labelledby="ac-h-aman"><div class="ac-sec-h"><span class="ac-sec-i">' + ico("shield") + '</span><div><h2 id="ac-h-aman">Keamanan Akun</h2><p>Email, kata sandi, dan sesi masuk. Perubahan diproses oleh Supabase Auth.</p></div></div>' +
        '<div class="ac-stack"><div id="ac-email" class="ac-blk"></div>' + (o.extraSecurity ? '<div id="ac-extra" class="ac-blk">' + o.extraSecurity + "</div>" : "") + '<div id="ac-pass" class="ac-blk"></div><div id="ac-sess" class="ac-blk"></div></div></section>' +
        '<section class="ac-sec" id="ac-s-notif" aria-labelledby="ac-h-notif"><div class="ac-sec-h"><span class="ac-sec-i">' + ico("bell") + '</span><div><h2 id="ac-h-notif">Preferensi Notifikasi</h2><p>Pilih kanal untuk pengumuman dan pengingat. Pesan penting transaksi tidak terpengaruh.</p></div></div><div id="ac-notif"></div></section>' +
        "</div>";
      Array.prototype.forEach.call(host.querySelectorAll("[data-go]"), function (b) { b.addEventListener("click", function () { var t = d.getElementById(b.dataset.go); if (t) { t.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); } }); });
    }

    /* ---------------- header profil ---------------- */
    function hero() {
      var n = displayName();
      $("#ac-hero").innerHTML =
        '<div class="ac-av' + (av.url ? " has" : "") + '">' + (av.url ? '<img src="' + esc(av.url) + '" alt="Foto profil ' + esc(n) + '" width="88" height="88">' : '<span aria-hidden="true">' + esc(n.charAt(0).toUpperCase()) + "</span>") + "</div>" +
        '<div class="ac-id"><h2>' + esc(n) + '</h2><p class="ac-mail">' + esc(user.email || "") + "</p>" +
        '<div class="ac-badges">' + (verified() ? '<span class="ac-b ok">' + ico("check") + "Email terverifikasi</span>" : '<span class="ac-b warn">Email belum diverifikasi</span>') +
        (o.roleLabel ? '<span class="ac-b">' + esc(o.roleLabel) + "</span>" : "") +
        ((profile.created_at || user.created_at) ? '<span class="ac-b soft">Bergabung ' + esc(dateId(profile.created_at || user.created_at)) + "</span>" : "") + "</div>" +
        (av.state === "ready" ? '<div class="ac-av-act"><button type="button" class="btn o sm" id="av-pick">' + ico("camera") + (av.path ? "Ubah foto" : "Unggah foto") + "</button>" + (av.path ? '<button type="button" class="btn o sm bad" id="av-rm">Hapus foto</button>' : "") + '<span class="ac-st" id="ac-st-av" role="status" aria-live="polite"></span></div><p class="ac-hint ac-av-h">JPG, PNG, atau WebP. Foto dipotong persegi dan dikecilkan otomatis.</p>'
          : av.state === "unavailable" ? '<p class="ac-hint ac-av-h" role="status">Unggah foto profil belum aktif di server.</p>' : "") + "</div>";
    }
    function avStatus(t, k) { var e = $("#ac-st-av"); if (e) { e.className = "ac-st" + (k ? " " + k : ""); e.textContent = t; } }
    function avBusy(on, label) { var b = $("#av-pick"), r = $("#av-rm"); if (b) { b.disabled = on; if (label) b.lastChild.textContent = label; } if (r) r.disabled = on; }
    /* Kecilkan di browser: potong persegi tengah 512x512, JPEG (membuang metadata EXIF/lokasi), putih di belakang transparansi. */
    function shrink(file) {
      return new Promise(function (res, rej) {
        function draw(img, w, h) {
          var c = d.createElement("canvas"), n = Math.min(w, h), x = (w - n) / 2, y = (h - n) / 2; c.width = c.height = 512;
          var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 512, 512); g.imageSmoothingQuality = "high"; g.drawImage(img, x, y, n, n, 0, 0, 512, 512);
          c.toBlob(function (b) { if (b && b.size > 900 * 1024) c.toBlob(function (b2) { b2 ? res(b2) : rej(); }, "image/jpeg", 0.7); else b ? res(b) : rej(); }, "image/jpeg", 0.86);
        }
        if (window.createImageBitmap) { createImageBitmap(file).then(function (bm) { draw(bm, bm.width, bm.height); }, rej); return; }
        var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); draw(im, im.naturalWidth, im.naturalHeight); }; im.onerror = function () { URL.revokeObjectURL(u); rej(); }; im.src = u;
      });
    }
    function signed(path) { return Promise.resolve(sb.storage.from("avatars").createSignedUrl(path, 3600)).then(function (r) { return r && r.data && r.data.signedUrl ? r.data.signedUrl : ""; }, function () { return ""; }); }
    function setAvatar(path, url) { av.path = path; av.url = url; hero(); if (o.onAvatar) o.onAvatar(url); }
    function pickFile(file) {
      if (!file) return;
      if (["image/jpeg", "image/png", "image/webp"].indexOf(file.type) < 0) return avStatus("Format tidak didukung. Pilih JPG, PNG, atau WebP.", "bad");
      if (file.size > 8 * 1024 * 1024) return avStatus("Berkas terlalu besar (maksimal 8 MB).", "bad");
      var old = av.path, path = user.id + "/" + Date.now() + ".jpg"; avBusy(true, "Mengunggah..."); avStatus("");
      function bad(stage, err) { var e = new Error(stage); e.stage = stage; e.err = err || null; return e; }
      shrink(file).then(null, function () { throw bad("proses"); }).then(function (blob) {
        return sb.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", cacheControl: "3600", upsert: false }).then(function (u) {
          if (u.error) throw bad("unggah", u.error);
          return sb.from("profiles").update({ avatar_path: path }).eq("id", user.id).then(function (r) {
            if (r.error) { sb.storage.from("avatars").remove([path]); throw bad("simpan", r.error); }
            return signed(path).then(function (url) { setAvatar(path, url); avStatus("Foto diperbarui.", "ok"); toast("Foto profil diperbarui.", "ok"); if (old) sb.storage.from("avatars").remove([old]); });
          }, function (er) { sb.storage.from("avatars").remove([path]); throw bad("simpan", er); });
        }, function (er) { throw bad("unggah", er); });
      }).then(null, function (e) { avBusy(false, av.path ? "Ubah foto" : "Unggah foto"); avStatus(avReason(e), "bad"); });
    }
    /* Alasan gagal yang bisa dipahami pengguna (+ kode untuk bantuan). Tidak pernah menampilkan "Gagal" tanpa sebab. */
    function avReason(e) {
      var er = (e && e.err) || {}, msg = String(er.message || er.error || "").toLowerCase(), code = String(er.code || er.statusCode || er.status || ""), tag = code ? " (kode: " + code + ")" : "";
      if (e && e.stage === "proses") return "Foto tidak bisa diproses di browser ini. Coba foto lain berformat JPG atau PNG.";
      if (e && e.stage === "unggah") {
        if (/failed to fetch|network|load failed/.test(msg) || (!msg && !code)) return "Tidak bisa terhubung ke penyimpanan. Periksa koneksi internet lalu coba lagi.";
        if (/bucket not found/.test(msg)) return "Penyimpanan foto belum disiapkan di server. Hubungi tim NusaMora." + tag;
        if (/too large|payload|size/.test(msg) || code === "413") return "Ukuran foto terlalu besar. Pilih foto yang lebih kecil." + tag;
        if (/mime|type/.test(msg) || code === "415") return "Format foto tidak diizinkan oleh server. Gunakan JPG, PNG, atau WebP." + tag;
        if (/row-level|unauthorized|jwt|permission|forbidden/.test(msg) || code === "403" || code === "401") return "Anda tidak punya izin mengunggah. Keluar lalu masuk lagi, atau hubungi tim NusaMora." + tag;
        return "Foto gagal diunggah ke penyimpanan: " + String(er.message || "kesalahan tidak dikenal").slice(0, 120) + tag;
      }
      if (e && e.stage === "simpan") {
        if (code === "42501" || /permission denied/.test(msg)) return "Foto terunggah tetapi server belum mengizinkan menyimpannya ke profil (izin kolom). Hubungi tim NusaMora." + tag;
        if (code === "23514") return "Server menolak alamat foto (aturan folder). Hubungi tim NusaMora." + tag;
        if (/failed to fetch|network/.test(msg)) return "Foto terunggah tetapi koneksi terputus saat menyimpan ke profil. Coba lagi.";
        return "Foto terunggah tetapi gagal disimpan ke profil: " + String(er.message || "kesalahan tidak dikenal").slice(0, 120) + tag;
      }
      return "Gagal memproses foto. Coba lagi.";
    }
    function removeAvatar() {
      var b = $("#av-rm"); if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Yakin hapus?"; setTimeout(function () { if (b.isConnected) { b.dataset.sure = ""; b.textContent = "Hapus foto"; } }, 6000); return; }
      var old = av.path; avBusy(true); b.textContent = "Menghapus...";
      sb.from("profiles").update({ avatar_path: null }).eq("id", user.id).then(function (r) {
        if (r.error) { avBusy(false); b.textContent = "Hapus foto"; b.dataset.sure = ""; return avStatus("Gagal menghapus foto. Coba lagi.", "bad"); }
        sb.storage.from("avatars").remove([old]); setAvatar("", ""); avStatus("Foto dihapus.", "ok"); toast("Foto profil dihapus.", "ok");
      }, function () { avBusy(false); b.textContent = "Hapus foto"; avStatus("Tidak bisa terhubung. Coba lagi.", "bad"); });
    }
    function loadAvatar() {
      sb.from("profiles").select("avatar_path").eq("id", user.id).maybeSingle().then(function (r) {
        if (r.error) { var c = String(r.error.code || "") + " " + String(r.error.message || ""); av.state = /42703|PGRST204|avatar_path/.test(c) ? "unavailable" : "error"; return hero(); }
        av.state = "ready"; var p = r.data && r.data.avatar_path ? String(r.data.avatar_path) : "";
        if (!p) return hero();
        signed(p).then(function (url) { av.path = p; av.url = url; hero(); if (o.onAvatar) o.onAvatar(url); });
      }, function () { av.state = "error"; hero(); });
    }
    function wireAvatar() {
      $("#ac-hero").addEventListener("click", function (e) { if (e.target.closest("#av-pick")) $("#av-file").click(); else if (e.target.closest("#av-rm")) removeAvatar(); });
      $("#av-file").addEventListener("change", function (e) { var f = e.target.files && e.target.files[0]; e.target.value = ""; pickFile(f); });
    }

    /* ---------------- informasi profil ---------------- */
    function profilForm() {
      $("#ac-profil").innerHTML =
        '<form id="ac-f-prof" class="ac-form" novalidate><div class="ac-grid">' +
        '<div class="ac-f"><label for="p-name">Nama lengkap</label><input type="text" id="p-name" maxlength="80" autocomplete="name" value="' + esc(base.name) + '" aria-describedby="e-name"><p class="ac-err" id="e-name" role="alert"></p></div>' +
        '<div class="ac-f"><label for="p-wa">Nomor WhatsApp</label><input type="tel" id="p-wa" inputmode="tel" autocomplete="tel" placeholder="08123456789" value="' + esc(base.wa) + '" aria-describedby="h-wa e-wa"><p class="ac-hint" id="h-wa">Dipakai untuk notifikasi WhatsApp bila Anda aktifkan. Boleh dikosongkan.</p><p class="ac-err" id="e-wa" role="alert"></p></div>' +
        '<div class="ac-f full"><label for="p-em">Email akun</label><input type="email" id="p-em" value="' + esc(user.email || "") + '" readonly aria-describedby="h-em"><p class="ac-hint" id="h-em">Untuk mengubah email, gunakan bagian <button type="button" class="ac-link" data-go="ac-email">Keamanan Akun</button>.</p></div></div>' +
        '<div class="ac-act"><p class="ac-st" id="ac-st-prof" role="status" aria-live="polite"></p><button class="btn" type="submit" id="p-go" disabled>Simpan perubahan</button></div></form>';
      var f = $("#ac-f-prof"), nm = $("#p-name"), wa = $("#p-wa"), go = $("#p-go");
      function errName() { return nm.value.trim().length < 2 ? "Isi nama lengkap Anda (minimal 2 karakter)." : ""; }
      function errWa() { var w = normWa(wa.value); return w && !/^\+[0-9]{8,15}$/.test(w) ? "Nomor WhatsApp belum benar. Contoh: 08123456789." : ""; }
      function show(id, input, m) { $(id).textContent = m; if (m) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid"); }
      function dirty() { go.disabled = (nm.value.trim() === base.name && normWa(wa.value) === normWa(base.wa)); $("#ac-st-prof").textContent = ""; }
      nm.addEventListener("input", function () { if ($("#e-name").textContent) show("#e-name", nm, errName()); dirty(); }); nm.addEventListener("blur", function (e) { if (!toBtn(e)) show("#e-name", nm, errName()); });
      wa.addEventListener("input", function () { if ($("#e-wa").textContent) show("#e-wa", wa, errWa()); dirty(); }); wa.addEventListener("blur", function (e) { if (!toBtn(e)) show("#e-wa", wa, errWa()); });
      f.addEventListener("submit", function (e) {
        e.preventDefault(); var a = errName(), b = errWa(); show("#e-name", nm, a); show("#e-wa", wa, b);
        if (a || b) { (a ? nm : wa).focus(); return; }
        var n = nm.value.trim(), w = normWa(wa.value); go.disabled = true; go.textContent = "Menyimpan..."; f.setAttribute("aria-busy", "true");
        sb.from("profiles").update({ full_name: n, whatsapp: w || null }).eq("id", user.id).then(function (r) {
          f.removeAttribute("aria-busy"); go.textContent = "Simpan perubahan";
          if (r.error) { go.disabled = false; $("#ac-st-prof").className = "ac-st bad"; $("#ac-st-prof").textContent = "Gagal menyimpan. Periksa koneksi lalu coba lagi."; return; }
          profile.full_name = n; profile.whatsapp = w || null; base = { name: n, wa: w }; wa.value = w;
          $("#ac-st-prof").className = "ac-st ok"; $("#ac-st-prof").textContent = "Perubahan tersimpan."; toast("Profil diperbarui.", "ok");
          hero(); notifView(); if (o.onProfile) o.onProfile(profile); dirty(); $("#ac-st-prof").textContent = "Perubahan tersimpan.";
        }, function () { f.removeAttribute("aria-busy"); go.disabled = false; go.textContent = "Simpan perubahan"; $("#ac-st-prof").className = "ac-st bad"; $("#ac-st-prof").textContent = "Gagal menyimpan. Periksa koneksi lalu coba lagi."; });
      });
    }

    /* ---------------- email ---------------- */
    function emailErr(e) {
      var c = String((e && (e.code || e.message)) || "").toLowerCase();
      if (c.indexOf("rate") > -1 || (e && e.status === 429)) return "Terlalu sering meminta email. Tunggu beberapa menit lalu coba lagi.";
      if (c.indexOf("email_exists") > -1 || c.indexOf("already") > -1 || c.indexOf("registered") > -1) return "Email ini tidak dapat dipakai. Gunakan alamat lain.";
      if (c.indexOf("invalid") > -1) return "Format email belum benar.";
      return "Gagal mengirim konfirmasi. Coba lagi.";
    }
    function emailBlock() {
      var pend = user.new_email || "";
      $("#ac-email").innerHTML =
        '<div class="ac-blk-h"><span class="ac-blk-i">' + ico("mail") + '</span><div><h3>Alamat email</h3><p>Email saat ini: <b>' + esc(user.email || "") + "</b> " + (verified() ? '<span class="ac-b ok sm">Terverifikasi</span>' : '<span class="ac-b warn sm">Belum terverifikasi</span>') + "</p></div></div>" +
        (pend ? '<div class="ac-note" role="status"><b>Menunggu konfirmasi.</b> Kami mengirim tautan ke <b>' + esc(user.email) + "</b> dan <b>" + esc(pend) + "</b>. Email baru aktif setelah tautan di kedua kotak masuk dibuka. Periksa juga folder spam.<div class=\"ac-note-a\"><button type=\"button\" class=\"btn o sm\" id=\"em-resend\">Kirim ulang konfirmasi</button><span class=\"ac-st\" id=\"ac-st-resend\" role=\"status\" aria-live=\"polite\"></span></div></div>" : "") +
        '<form id="ac-f-email" class="ac-form" novalidate><div class="ac-f"><label for="em-new">Email baru</label><input type="email" id="em-new" autocomplete="email" placeholder="nama@email.com" aria-describedby="e-em"><p class="ac-err" id="e-em" role="alert"></p></div>' +
        '<div class="ac-act"><p class="ac-st" id="ac-st-em" role="status" aria-live="polite"></p><button class="btn o" type="submit" id="em-go">Kirim konfirmasi</button></div></form>';
      var f = $("#ac-f-email"), inp = $("#em-new"), go = $("#em-go");
      function err() { var v = inp.value.trim(); if (!v) return "Isi email baru Anda."; if (!EMAIL_RE.test(v)) return "Format email belum benar."; if (v.toLowerCase() === String(user.email || "").toLowerCase()) return "Email baru sama dengan email saat ini."; return ""; }
      function show(m) { $("#e-em").textContent = m; if (m) inp.setAttribute("aria-invalid", "true"); else inp.removeAttribute("aria-invalid"); }
      inp.addEventListener("input", function () { if ($("#e-em").textContent) show(err()); }); inp.addEventListener("blur", function (e) { if (inp.value && !toBtn(e)) show(err()); });
      f.addEventListener("submit", function (e) {
        e.preventDefault(); var m = err(); show(m); if (m) { inp.focus(); return; }
        var v = inp.value.trim(); go.disabled = true; go.textContent = "Mengirim..."; f.setAttribute("aria-busy", "true");
        sb.auth.updateUser({ email: v }, { emailRedirectTo: SITE + "/masuk" }).then(function (r) {
          f.removeAttribute("aria-busy");
          if (r.error) { go.disabled = false; go.textContent = "Kirim konfirmasi"; show(emailErr(r.error)); return; }
          user.new_email = (r.data && r.data.user && r.data.user.new_email) || v; toast("Tautan konfirmasi dikirim.", "ok"); emailBlock();
        }, function () { f.removeAttribute("aria-busy"); go.disabled = false; go.textContent = "Kirim konfirmasi"; show("Tidak bisa terhubung. Coba lagi."); });
      });
      var rs = $("#em-resend"); if (rs) rs.addEventListener("click", function () {
        rs.disabled = true; rs.textContent = "Mengirim..."; var st = $("#ac-st-resend");
        sb.auth.resend({ type: "email_change", email: pend, options: { emailRedirectTo: SITE + "/masuk" } }).then(function (r) {
          rs.disabled = false; rs.textContent = "Kirim ulang konfirmasi";
          if (r.error) { st.className = "ac-st bad"; st.textContent = emailErr(r.error); return; } st.className = "ac-st ok"; st.textContent = "Konfirmasi dikirim ulang."; toast("Konfirmasi dikirim ulang.", "ok");
        }, function () { rs.disabled = false; rs.textContent = "Kirim ulang konfirmasi"; st.className = "ac-st bad"; st.textContent = "Tidak bisa terhubung. Coba lagi."; });
      });
    }

    /* ---------------- password ---------------- */
    function pwField(id, label, auto, desc) {
      return '<div class="ac-f"><label for="' + id + '">' + label + '</label><div class="ac-pwf"><input type="password" id="' + id + '" autocomplete="' + auto + '" aria-describedby="e-' + id + (desc ? " " + desc : "") + '"><button type="button" class="ac-eye" data-eye="' + id + '" aria-pressed="false" aria-label="Tampilkan ' + label.toLowerCase() + '">' + ico("eye") + '</button></div><p class="ac-err" id="e-' + id + '" role="alert"></p></div>';
    }
    function passBlock() {
      $("#ac-pass").innerHTML =
        '<div class="ac-blk-h"><span class="ac-blk-i">' + ico("lock") + "</span><div><h3>Ganti kata sandi</h3><p>" + (mode === "admin" ? "Kata sandi admin harus lebih kuat daripada akun pelanggan." : "Gunakan kata sandi unik yang tidak dipakai di layanan lain.") + "</p></div></div>" +
        '<form id="f-pw" class="ac-form" novalidate><div class="ac-grid">' + pwField("pw0", "Kata sandi saat ini", "current-password") + '<div class="ac-f ac-sp"></div>' +
        pwField("pw1", "Kata sandi baru", "new-password", "pw-meter") + pwField("pw2", "Konfirmasi kata sandi baru", "new-password") + "</div>" +
        '<div class="ac-meter" id="pw-meter" aria-live="polite"><div class="ac-bar" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span id="pw-lbl">Kekuatan: -</span></div>' +
        '<ul class="ac-rules" id="pw-h">' + hints.map(function (h, i) { return '<li data-i="' + i + '"><span class="ac-dot" aria-hidden="true"></span><span>' + esc(h[0]) + '</span><span class="sr">belum terpenuhi</span></li>'; }).join("") + "</ul>" +
        '<div class="ac-act"><p class="ac-st" id="e-pw" role="alert"></p><button class="btn" type="submit" id="pw-go">Perbarui kata sandi</button></div></form>';
      var f = $("#f-pw"), p0 = $("#pw0"), p1 = $("#pw1"), p2 = $("#pw2"), go = $("#pw-go");
      Array.prototype.forEach.call(f.querySelectorAll("[data-eye]"), function (b) { b.addEventListener("click", function () {
        var i = d.getElementById(b.dataset.eye), on = i.type === "password"; i.type = on ? "text" : "password";
        b.setAttribute("aria-pressed", on ? "true" : "false"); b.setAttribute("aria-label", (on ? "Sembunyikan " : "Tampilkan ") + b.getAttribute("aria-label").replace(/^(Tampilkan|Sembunyikan) /, "")); b.innerHTML = ico(on ? "eyeoff" : "eye");
      }); });
      function put(id, m) { var e = d.getElementById("e-" + id), i = d.getElementById(id); e.textContent = m; if (m) i.setAttribute("aria-invalid", "true"); else i.removeAttribute("aria-invalid"); }
      function rules() {
        var p = p1.value, ok = true;
        Array.prototype.forEach.call($("#pw-h").children, function (li) {
          var h = hints[Number(li.dataset.i)], y = h[1](p), met = !!p && y;
          li.className = p ? (met ? "ok" : (h[2] ? "bad" : "")) : ""; li.lastChild.textContent = met ? "terpenuhi" : "belum terpenuhi";
          if (h[2] && !met) ok = false;
        });
        var s = strength(p, hints); $("#pw-meter").className = "ac-meter s" + s.n; $("#pw-lbl").textContent = "Kekuatan: " + (s.t || "-");
        return ok;
      }
      function chk0() { return p0.value ? "" : "Isi kata sandi Anda saat ini."; }
      function chk1() { if (!p1.value) return "Isi kata sandi baru."; if (!rules()) return "Kata sandi baru belum memenuhi semua syarat di bawah."; if (p0.value && p1.value === p0.value) return "Kata sandi baru tidak boleh sama dengan yang lama."; return ""; }
      function chk2() { if (!p2.value) return "Ulangi kata sandi baru."; return p2.value !== p1.value ? "Kedua kata sandi belum sama." : ""; }
      p0.addEventListener("input", function () { if ($("#e-pw0").textContent) put("pw0", chk0()); if ($("#e-pw1").textContent && p1.value) put("pw1", chk1()); });
      p1.addEventListener("input", function () { rules(); if ($("#e-pw1").textContent) put("pw1", chk1()); if (p2.value) put("pw2", chk2()); });
      p2.addEventListener("input", function () { if (p2.value) put("pw2", chk2()); else put("pw2", ""); });
      p1.addEventListener("blur", function (e) { if (p1.value && !toBtn(e)) put("pw1", chk1()); }); p2.addEventListener("blur", function (e) { if (p2.value && !toBtn(e)) put("pw2", chk2()); });
      function busy(t) { go.disabled = !!t; go.textContent = t || "Perbarui kata sandi"; if (t) f.setAttribute("aria-busy", "true"); else f.removeAttribute("aria-busy"); }
      function fail(m) { busy(""); var s = $("#e-pw"); s.className = "ac-st bad"; s.textContent = m; }
      /* Klien sementara: memverifikasi password lama TANPA mengganti sesi aktif (persistSession: false), lalu sesinya dicabut. */
      function verifyCurrent(pw) {
        var vc = window.supabase && C.SUPABASE_URL ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "nm-verify-pw" } }) : null;
        if (!vc) return Promise.resolve("Tidak bisa memverifikasi saat ini. Muat ulang halaman.");
        return vc.auth.signInWithPassword({ email: user.email, password: pw }).then(function (r) {
          if (r.error) { var c = String(r.error.code || r.error.message || "").toLowerCase(); return (r.error.status === 429 || c.indexOf("rate") > -1) ? "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi." : (c.indexOf("invalid") > -1 || r.error.status === 400 ? "Kata sandi saat ini salah." : "Tidak bisa memverifikasi kata sandi saat ini. Coba lagi."); }
          return Promise.resolve(vc.auth.signOut({ scope: "local" })).then(function () { return ""; }, function () { return ""; });
        }, function () { return "Tidak bisa terhubung. Coba lagi."; });
      }
      function setNew(pw) {
        if (o.setPassword) return o.setPassword(pw);
        return sb.auth.updateUser({ password: pw }).then(function (r) {
          if (!r.error) return "";
          var c = String(r.error.code || r.error.message || "").toLowerCase();
          if (c.indexOf("same_password") > -1 || c.indexOf("different from the old") > -1) return "Kata sandi baru tidak boleh sama dengan yang lama.";
          if (c.indexOf("weak") > -1 || c.indexOf("pwned") > -1 || c.indexOf("leak") > -1) return "Kata sandi terlalu mudah ditebak atau pernah bocor. Pilih yang lain.";
          if (c.indexOf("rate") > -1) return "Terlalu sering. Coba lagi beberapa menit lagi.";
          return "Gagal memperbarui kata sandi. Coba lagi.";
        }, function () { return "Tidak bisa terhubung. Coba lagi."; });
      }
      f.addEventListener("submit", function (e) {
        e.preventDefault(); var s = $("#e-pw"); s.className = "ac-st"; s.textContent = "";
        var a = chk0(), b = chk1(), c = chk2(); put("pw0", a); put("pw1", b); put("pw2", c);
        if (a || b || c) { (a ? p0 : b ? p1 : p2).focus(); return; }
        busy("Memverifikasi..."); var pwNew = p1.value;
        verifyCurrent(p0.value).then(function (m) {
          if (m) { put("pw0", m); busy(""); p0.focus(); return; }
          busy("Menyimpan...");
          return setNew(pwNew).then(function (msg) {
            if (msg) return fail(msg);
            busy(""); p0.value = ""; p1.value = ""; p2.value = ""; rules(); put("pw0", ""); put("pw1", ""); put("pw2", "");
            Array.prototype.forEach.call(f.querySelectorAll("[data-eye]"), function (bt) { var i = d.getElementById(bt.dataset.eye); if (i.type !== "password") bt.click(); });
            s.className = "ac-st ok"; s.textContent = "Kata sandi berhasil diperbarui."; toast("Kata sandi diperbarui.", "ok"); if (o.afterPassword) o.afterPassword();
          });
        });
      });
    }

    /* ---------------- sesi ---------------- */
    function sessBlock() {
      $("#ac-sess").innerHTML = '<div class="ac-blk-h"><span class="ac-blk-i">' + ico("shield") + "</span><div><h3>Sesi masuk</h3><p>Curiga akun dipakai orang lain, atau lupa keluar di perangkat umum? Keluarkan semua perangkat lain. Perangkat ini tetap masuk.</p></div></div>" +
        '<div class="ac-act"><p class="ac-st" id="ac-st-sess" role="status" aria-live="polite"></p><button type="button" class="btn o" id="ss-go">Keluar dari perangkat lain</button></div>';
      var b = $("#ss-go"), st = $("#ac-st-sess");
      b.addEventListener("click", function () {
        if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Klik lagi untuk konfirmasi"; setTimeout(function () { b.dataset.sure = ""; b.textContent = "Keluar dari perangkat lain"; }, 6000); return; }
        b.disabled = true; b.textContent = "Memproses..."; b.dataset.sure = "";
        sb.auth.signOut({ scope: "others" }).then(function (r) {
          b.disabled = false; b.textContent = "Keluar dari perangkat lain";
          if (r && r.error) { st.className = "ac-st bad"; st.textContent = "Gagal. Coba lagi."; return; } st.className = "ac-st ok"; st.textContent = "Semua perangkat lain sudah dikeluarkan."; toast("Perangkat lain dikeluarkan.", "ok");
        }, function () { b.disabled = false; b.textContent = "Keluar dari perangkat lain"; st.className = "ac-st bad"; st.textContent = "Tidak bisa terhubung. Coba lagi."; });
      });
    }

    /* ---------------- notifikasi ---------------- */
    var PREF_ROWS = [["pengumuman", "Pengumuman & informasi", "Kabar fitur baru, promo, dan pemberitahuan umum dari NusaMora."], ["pengingat", "Pengingat langganan", "Pengingat sebelum masa aktif paket undangan Anda berakhir."]];
    function prefKey(ch, row) { return (ch === "email" ? "email_" : "wa_") + row; }
    function notifView() {
      var h = $("#ac-notif"); if (!h) return;
      if (prefs.state === "loading") { h.innerHTML = '<div class="ac-skel" aria-hidden="true"></div><p class="sr" role="status">Memuat preferensi...</p>'; return; }
      if (prefs.state === "unavailable") { h.innerHTML = '<div class="ac-note" role="status"><b>Pengaturan ini belum aktif di server.</b> Pengiriman notifikasi saat ini mengikuti kebijakan NusaMora dan belum bisa diatur per akun. Tidak ada yang perlu Anda lakukan.</div>'; return; }
      if (prefs.state === "error") { h.innerHTML = '<div class="ac-note bad" role="alert">Preferensi belum bisa dimuat. <button type="button" class="ac-link" id="nt-retry">Coba lagi</button></div>'; $("#nt-retry").addEventListener("click", loadPrefs); return; }
      var hasWa = !!normWa(profile.whatsapp), v = prefs.vals;
      h.innerHTML = '<form id="ac-f-notif" class="ac-form" novalidate><ul class="ac-prefs">' + PREF_ROWS.map(function (r) {
        return '<li class="ac-pref"><div class="ac-pref-t"><b>' + r[1] + "</b><span>" + r[2] + '</span></div><div class="ac-chs">' +
          ["email", "whatsapp"].map(function (ch) {
            var k = prefKey(ch === "email" ? "email" : "wa", r[0]), off = ch === "whatsapp" && !hasWa, id = "n-" + k;
            return '<label class="ac-sw' + (off ? " dis" : "") + '" for="' + id + '"><input type="checkbox" role="switch" id="' + id + '" data-k="' + k + '"' + (v[k] && !off ? " checked" : "") + (off ? " disabled" : "") + '><span class="ac-knob" aria-hidden="true"></span><span class="ac-sw-l">' + (ch === "email" ? "Email" : "WhatsApp") + "</span></label>";
          }).join("") + "</div></li>";
      }).join("") + "</ul>" +
        '<p class="ac-hint">Email dikirim ke <b>' + esc(user.email || "") + "</b>. " + (hasWa ? "WhatsApp dikirim ke <b>" + esc(maskWa(normWa(profile.whatsapp))) + "</b>." : 'Untuk WhatsApp, <button type="button" class="ac-link" data-go="ac-s-profil">tambahkan nomor Anda</button> di Informasi Profil.') + "</p>" +
        '<p class="ac-hint">Notifikasi transaksi (pembayaran, undangan aktif, balasan tiket) tidak dipengaruhi pengaturan ini.</p>' +
        '<div class="ac-act"><p class="ac-st" id="ac-st-nt" role="status" aria-live="polite"></p><button class="btn" type="submit" id="nt-go" disabled>Simpan preferensi</button></div></form>';
      var f = $("#ac-f-notif"), go = $("#nt-go");
      function cur() { var r = {}; Array.prototype.forEach.call(f.querySelectorAll("[data-k]"), function (i) { r[i.dataset.k] = i.disabled ? v[i.dataset.k] : i.checked; }); return r; }
      function dirty() { var c = cur(); go.disabled = Object.keys(c).every(function (k) { return c[k] === prefs.saved[k]; }); $("#ac-st-nt").textContent = ""; }
      f.addEventListener("change", dirty);
      f.addEventListener("submit", function (e) {
        e.preventDefault(); var c = cur(), row = { user_id: user.id }; Object.keys(c).forEach(function (k) { row[k] = c[k]; });
        go.disabled = true; go.textContent = "Menyimpan..."; f.setAttribute("aria-busy", "true"); var st = $("#ac-st-nt");
        sb.from("notif_preferences").upsert(row, { onConflict: "user_id" }).then(function (r) {
          f.removeAttribute("aria-busy"); go.textContent = "Simpan preferensi";
          if (r.error) { go.disabled = false; st.className = "ac-st bad"; st.textContent = "Gagal menyimpan. Coba lagi."; return; }
          prefs.saved = c; prefs.vals = c; st.className = "ac-st ok"; st.textContent = "Preferensi tersimpan."; toast("Preferensi notifikasi disimpan.", "ok"); go.disabled = true;
        }, function () { f.removeAttribute("aria-busy"); go.textContent = "Simpan preferensi"; go.disabled = false; st.className = "ac-st bad"; st.textContent = "Tidak bisa terhubung. Coba lagi."; });
      });
    }
    function loadPrefs() {
      prefs.state = "loading"; notifView();
      var def = { email_pengumuman: true, wa_pengumuman: true, email_pengingat: true, wa_pengingat: true };
      sb.from("notif_preferences").select("email_pengumuman,wa_pengumuman,email_pengingat,wa_pengingat").eq("user_id", user.id).maybeSingle().then(function (r) {
        if (r.error) { var c = String(r.error.code || ""); prefs.state = (c === "42P01" || c === "PGRST205" || c === "PGRST200") ? "unavailable" : "error"; return notifView(); }
        var v = {}; Object.keys(def).forEach(function (k) { v[k] = r.data && typeof r.data[k] === "boolean" ? r.data[k] : def[k]; });
        prefs.vals = v; prefs.saved = JSON.parse(JSON.stringify(v)); prefs.state = "ready"; notifView();
      }, function () { prefs.state = "error"; notifView(); });
    }

    frame(); wireAvatar(); hero(); profilForm(); emailBlock(); passBlock(); sessBlock(); loadPrefs(); loadAvatar();
    if (o.afterMount) o.afterMount();
    host.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest(".ac-link[data-go]"); if (!b) return; var t = d.getElementById(b.dataset.go); if (t) t.scrollIntoView({ block: "start" }); if (b.dataset.go === "ac-s-profil") { var i = $("#p-wa"); if (i) i.focus({ preventScroll: true }); } });
    return { refreshHero: hero };
  }
  window.NMAccount = { mount: mount, strength: strength, normWa: normWa, hints: HINTS_CUSTOMER };
})();
