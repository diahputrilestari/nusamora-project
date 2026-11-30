# Uji UI "Akun & Keamanan" (dashboard pelanggan /akun#profil) di Chromium. supabase-js diganti stub (tanpa jaringan/Supabase sungguhan).
# Pakai: python3 ops/tests/akun-profil.ui.test.py  (butuh: python playwright + chromium)
import http.server, socketserver, threading, os, sys, re, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def translate_path(self, p):
        p = p.split("?")[0]; p = "/akun.html" if p == "/akun" else p
        return os.path.join(ROOT, p.lstrip("/"))
srv = socketserver.TCPServer(("127.0.0.1", 0), Q); BASE = "http://127.0.0.1:%d" % srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
STUB = r"""window.__c=[];
function ok(d){return Promise.resolve({data:d===undefined?null:d,error:null})}
var PROFILE={full_name:'Rani Uji',whatsapp:null,created_at:'2026-11-04T10:00:00Z'};
function tbl(t){var st={op:'select',row:null,cols:''};var o={};
 ['order','range','or','in','eq','limit','neq','gte','lte'].forEach(function(m){o[m]=function(){return o}});o.select=function(c){st.cols=c||'';return o};
 o.update=function(r){st.op='update';st.row=r;return o};o.upsert=function(r,opt){st.op='upsert';st.row=r;window.__c.push(['upsert:'+t,r,opt]);return o};
 function res(){
  if(t==='profiles'){if(st.op==='update'){window.__c.push(['update:profiles',st.row]);if(window.__FAILSAVE)return{data:null,error:{message:'x'}};if('avatar_path' in st.row){if(window.__AVFAIL==='db')return{data:null,error:{code:'42501',message:'permission denied for table profiles'}};PROFILE.avatar_path=st.row.avatar_path;return{data:null,error:null}}Object.assign(PROFILE,st.row);return{data:null,error:null}}
   if(st.cols==='avatar_path'){if(window.__AV!=='ready')return{data:null,error:{code:'42703',message:'column profiles.avatar_path does not exist'}};return{data:{avatar_path:PROFILE.avatar_path||null},error:null}}return{data:PROFILE,error:null}}
  if(t==='notif_preferences'){if(st.op==='upsert')return{data:null,error:null};
   if(window.__NP==='missing')return{data:null,error:{code:'PGRST205',message:'no table'}};return{data:window.__NPROW||null,error:null}}
  return{data:[],error:null}}
 o.maybeSingle=function(){return Promise.resolve(res()).then(function(r){if(Array.isArray(r.data))r.data=null;return r})};
 o.then=function(a,b){return Promise.resolve(res()).then(a,b)};return o}
var USER={id:'u1',email:'a@b.co',email_confirmed_at:'2026-11-04T10:00:00Z',created_at:'2026-11-04T10:00:00Z',user_metadata:{}};
window.supabase={createClient:function(){return{from:tbl,rpc:function(n){return ok(null)},
 storage:{from:function(b){return{upload:function(p,blob,opt){window.__c.push(['upload',b,p,opt,blob.size,blob.type]);return window.__AVFAIL==='up'?Promise.resolve({data:null,error:{message:'new row violates row-level security policy',statusCode:'403'}}):ok({path:p})},remove:function(a){window.__c.push(['remove',b,a]);return ok([])},createSignedUrl:function(p){return ok({signedUrl:'/assets/img/jawa-tengah-s1.webp?p='+encodeURIComponent(p)})}}}},
 functions:{invoke:function(){return ok({})}},
 auth:{getSession:function(){return Promise.resolve({data:{session:{access_token:'t',user:USER}}})},
  getUser:function(){return Promise.resolve({data:{user:Object.assign({},USER,window.__NEWEMAIL?{new_email:window.__NEWEMAIL}:{})}})},
  onAuthStateChange:function(){},signOut:function(o){window.__c.push(['signOut',o]);return Promise.resolve({error:null})},
  signInWithPassword:function(o){window.__c.push(['signin',o.email]);return Promise.resolve(o.password==='lama12345'?{data:{session:{}},error:null}:{data:null,error:{status:400,code:'invalid_credentials',message:'Invalid login credentials'}})},
  updateUser:function(o,opt){window.__c.push(['updateUser',o,opt]);if(o.password==='Sama12345!'&&0)return Promise.resolve({error:{code:'same_password'}});if(o.email==='dipakai@x.id')return Promise.resolve({data:null,error:{code:'email_exists',status:422,message:'x'}});return Promise.resolve({data:{user:{new_email:o.email}},error:null})},
  resend:function(o){window.__c.push(['resend',o]);return Promise.resolve({error:null})}}}}};"""
import struct, zlib
def png(w=640, h=360):
    raw = b"".join(b"\x00" + b"".join(bytes([x * 255 // w, y * 255 // h, 160]) for x in range(w)) for y in range(h))
    def ch(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw)) + ch(b"IEND", b"")
ok_n = bad_n = 0
def chk(n, c, d=""):
    global ok_n, bad_n
    if c: ok_n += 1; print("PASS", n)
    else: bad_n += 1; print("FAIL", n, d)
def calls(pg, name): return [c for c in pg.evaluate("window.__c") if c[0] == name]
def others(pg): return [c for c in calls(pg, "signOut") if c[1] and c[1].get("scope") == "others"]
def page(b, vw, vh, init=""):
    pg = b.new_page(viewport={"width": vw, "height": vh}); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/supabase-js@*/**", lambda r: r.fulfill(status=200, content_type="text/javascript", body=STUB))
    pg.route("**/fonts.g*/**", lambda r: r.abort())
    pg.route(re.compile(r".*/akun$"), lambda r: r.fulfill(status=200, content_type="text/html", body=re.sub(r'\s+integrity="[^"]*"', "", open(os.path.join(ROOT, "akun.html"), encoding="utf-8").read())))
    if init: pg.add_init_script(init)
    pg.goto(BASE + "/akun#profil"); pg.wait_for_selector("#ac-f-prof", timeout=15000); pg.wait_for_timeout(300)
    return pg, errs
with sync_playwright() as pw:
    b = pw.chromium.launch()
    # ---------- desktop: alur lengkap ----------
    pg, errs = page(b, 1280, 900, "window.__NP='missing'")
    chk("judul halaman Akun & Keamanan", "Akun & Keamanan" in pg.inner_text("#crumb") and "Akun & Keamanan" in pg.inner_text("h1"))
    H = pg.inner_text("#ac-hero")
    chk("header: nama, email, status verifikasi, paket/peran, tanggal gabung", all(x in H for x in ("Rani Uji", "a@b.co", "Email terverifikasi", "Pelanggan", "November 2026")), H)
    chk("avatar inisial", pg.inner_text(".ac-av").strip() == "R")
    chk("tiga kelompok bernama jelas", all(pg.locator(f"#ac-h-{k}").count() == 1 for k in ("profil", "aman", "notif")) and "Informasi Profil" in pg.inner_text("#ac-h-profil") and "Keamanan Akun" in pg.inner_text("#ac-h-aman") and "Preferensi Notifikasi" in pg.inner_text("#ac-h-notif"))
    chk("sidebar dashboard tetap ada", pg.locator("#nav a").count() >= 5 and pg.locator("#side").is_visible())
    # -- informasi profil
    chk("simpan nonaktif sebelum ada perubahan", pg.is_disabled("#p-go"))
    chk("email akun read-only", pg.get_attribute("#p-em", "readonly") is not None)
    pg.fill("#p-name", "A"); pg.press("#p-name", "Tab"); chk("nama 1 huruf -> galat inline + aria-invalid", "minimal 2" in pg.inner_text("#e-name") and pg.get_attribute("#p-name", "aria-invalid") == "true")
    pg.fill("#p-name", "Rani Baru"); pg.fill("#p-wa", "123"); pg.click("#p-go"); chk("WhatsApp salah -> galat inline, tidak disimpan", "belum benar" in pg.inner_text("#e-wa") and not calls(pg, "update:profiles"))
    pg.fill("#p-wa", "0812 3456 7890"); pg.click("#p-go"); pg.wait_for_selector("#ac-st-prof.ok")
    u = calls(pg, "update:profiles")
    chk("simpan -> update tabel profiles (nama + WhatsApp ternormalisasi +62)", len(u) == 1 and u[0][1] == {"full_name": "Rani Baru", "whatsapp": "+6281234567890"}, u)
    chk("sukses: pesan inline + header & chip topbar ikut berubah", "tersimpan" in pg.inner_text("#ac-st-prof") and "Rani Baru" in pg.inner_text("#ac-hero") and "Rani Baru" in pg.inner_text("#chip-n"))
    chk("setelah simpan tombol kembali nonaktif (tidak ada perubahan)", pg.is_disabled("#p-go"))
    # -- ganti email
    pg.fill("#em-new", "bukan-email"); pg.click("#em-go"); chk("email format salah -> galat inline", "Format email" in pg.inner_text("#e-em"))
    pg.fill("#em-new", "A@B.CO"); pg.click("#em-go"); chk("email sama (beda kapital) ditolak di klien", "sama" in pg.inner_text("#e-em") and not calls(pg, "updateUser"))
    pg.fill("#em-new", "dipakai@x.id"); pg.click("#em-go"); pg.wait_for_function("document.querySelector('#e-em').textContent.length>0 && !document.querySelector('#em-go').disabled")
    chk("galat Supabase (email sudah dipakai) -> pesan netral, tombol aktif lagi", "tidak dapat dipakai" in pg.inner_text("#e-em") and not pg.is_disabled("#em-go"))
    pg.fill("#em-new", "baru@x.id"); pg.click("#em-go"); pg.wait_for_selector("#em-resend")
    ue = [c for c in calls(pg, "updateUser") if c[1].get("email") == "baru@x.id"]
    chk("email valid -> auth.updateUser({email}) dengan emailRedirectTo ke /masuk", len(ue) == 1 and ue[0][2]["emailRedirectTo"].endswith("/masuk"), ue)
    chk("status menunggu konfirmasi menyebut email lama & baru", all(x in pg.inner_text("#ac-email") for x in ("Menunggu konfirmasi", "a@b.co", "baru@x.id")))
    chk("email akun tetap yang lama sampai dikonfirmasi", pg.input_value("#p-em") == "a@b.co")
    pg.click("#em-resend"); pg.wait_for_selector("#ac-st-resend.ok"); r = calls(pg, "resend")
    chk("kirim ulang -> auth.resend(type email_change)", len(r) == 1 and r[0][1]["type"] == "email_change" and r[0][1]["email"] == "baru@x.id")
    # -- ganti password
    pg.click("#pw-go"); chk("submit kosong -> tiga galat inline, tanpa panggilan auth", all(pg.inner_text(f"#e-pw{i}") for i in (0, 1, 2)) and not calls(pg, "signin"))
    pg.fill("#pw0", "lama12345"); pg.fill("#pw1", "abc"); chk("checklist & meter hidup saat mengetik", pg.locator("#pw-h li.bad").count() == 2 and "Lemah" in pg.inner_text("#pw-lbl"))
    pg.fill("#pw1", "lama12345"); pg.fill("#pw2", "lama12345"); pg.click("#pw-go"); chk("password baru sama dengan lama ditolak", "tidak boleh sama" in pg.inner_text("#e-pw1") and not calls(pg, "signin"))
    pg.fill("#pw1", "Baru-Kuat-2026!"); pg.fill("#pw2", "Baru-Kuat"); pg.click("#pw-go"); chk("konfirmasi tidak sama -> galat inline", "belum sama" in pg.inner_text("#e-pw2"))
    chk("meter menunjukkan kuat untuk password panjang", re.search("Kuat|Sangat", pg.inner_text("#pw-lbl")) is not None, pg.inner_text("#pw-lbl"))
    pg.fill("#pw2", "Baru-Kuat-2026!"); pg.fill("#pw0", "salah-banget"); pg.click("#pw-go"); pg.wait_for_function("/salah/.test(document.querySelector('#e-pw0').textContent)")
    chk("password lama salah -> ditolak, updateUser(password) tidak dipanggil", not [c for c in calls(pg, "updateUser") if "password" in c[1]])
    chk("tidak ada password yang dikirim ke tabel/panggilan data (hanya Auth)", all("password" not in json.dumps(c[1] if len(c) > 1 else "") for c in calls(pg, "update:profiles") + calls(pg, "upsert:notif_preferences")))
    pg.click('[data-eye="pw1"]'); chk("toggle visibilitas + label + aria-pressed", pg.get_attribute("#pw1", "type") == "text" and pg.get_attribute('[data-eye="pw1"]', "aria-pressed") == "true" and "Sembunyikan" in pg.get_attribute('[data-eye="pw1"]', "aria-label"))
    pg.click('[data-eye="pw1"]')
    pg.fill("#pw0", "lama12345"); pg.click("#pw-go"); pg.wait_for_selector("#e-pw.ok")
    up = [c for c in calls(pg, "updateUser") if "password" in c[1]]
    chk("password benar -> verifikasi lama (klien sementara) lalu auth.updateUser({password})", len(up) == 1 and up[0][1] == {"password": "Baru-Kuat-2026!"} and len(calls(pg, "signin")) >= 1)
    chk("sukses: pesan inline, kolom dikosongkan", "berhasil" in pg.inner_text("#e-pw") and pg.input_value("#pw0") == "" and pg.input_value("#pw1") == "" and pg.input_value("#pw2") == "")
    # -- sesi
    pg.click("#ss-go"); chk("keluar perangkat lain: klik pertama minta konfirmasi", "konfirmasi" in pg.inner_text("#ss-go") and not others(pg))
    pg.click("#ss-go"); pg.wait_for_selector("#ac-st-sess.ok"); so = others(pg)
    chk("klik kedua -> auth.signOut({scope:'others'}) (sesi sementara verifikasi dicabut dengan scope local)", len(so) == 1 and any(c[1] == {"scope": "local"} for c in calls(pg, "signOut")), calls(pg, "signOut"))
    # -- notifikasi (tabel belum ada)
    chk("tabel preferensi belum ada -> keterangan jujur, tanpa saklar palsu", "belum aktif di server" in pg.inner_text("#ac-notif") and pg.locator("#ac-notif input").count() == 0)
    chk("tanpa galat JS (desktop)", not errs, errs); pg.close()
    # ---------- notifikasi aktif ----------
    pg, errs = page(b, 1280, 900, "window.__NP='ok';window.__NPROW={email_pengumuman:true,wa_pengumuman:true,email_pengingat:false,wa_pengingat:true}")
    pg.wait_for_selector("#ac-f-notif")
    chk("4 saklar (2 kategori x email/WhatsApp), keadaan dari database", pg.locator("#ac-f-notif input[role=switch]").count() == 4 and not pg.is_checked("#n-email_pengingat") and pg.is_checked("#n-email_pengumuman"))
    chk("WhatsApp dinonaktifkan selama nomor belum diisi + petunjuk", pg.is_disabled("#n-wa_pengumuman") and pg.is_disabled("#n-wa_pengingat") and "tambahkan nomor" in pg.inner_text("#ac-notif"))
    chk("catatan: notifikasi transaksi tidak terpengaruh", "tidak dipengaruhi" in pg.inner_text("#ac-notif"))
    chk("simpan preferensi nonaktif sebelum diubah", pg.is_disabled("#nt-go"))
    pg.fill("#p-wa", "081234567890"); pg.click("#p-go"); pg.wait_for_selector("#ac-st-prof.ok"); pg.wait_for_selector("#n-wa_pengumuman:not([disabled])")
    chk("mengisi nomor WhatsApp mengaktifkan saklar WhatsApp", not pg.is_disabled("#n-wa_pengumuman") and "+6281" in pg.inner_text("#ac-notif"))
    pg.locator('label[for="n-email_pengumuman"]').click(); chk("mengubah saklar mengaktifkan tombol simpan", not pg.is_disabled("#nt-go"))
    pg.click("#nt-go"); pg.wait_for_selector("#ac-st-nt.ok"); up = calls(pg, "upsert:notif_preferences")
    chk("simpan -> upsert notif_preferences (user_id sendiri, onConflict user_id)", len(up) == 1 and up[0][1] == {"user_id": "u1", "email_pengumuman": False, "wa_pengumuman": True, "email_pengingat": False, "wa_pengingat": True} and up[0][2] == {"onConflict": "user_id"}, up)
    chk("tanpa galat JS (notifikasi aktif)", not errs, errs); pg.close()
    # ---------- foto profil ----------
    pg, errs = page(b, 1280, 900, "window.__NP='missing'")
    chk("foto: kolom/bucket belum ada di server -> keterangan jujur, tanpa tombol unggah palsu", "belum aktif di server" in pg.inner_text("#ac-hero") and pg.locator("#av-pick").count() == 0); pg.close()
    pg, errs = page(b, 1280, 900, "window.__NP='missing';window.__AV='ready'")
    pg.wait_for_selector("#av-pick")
    chk("foto: tombol Unggah foto + inisial saat belum ada foto", "Unggah foto" in pg.inner_text("#av-pick") and pg.locator("#av-rm").count() == 0 and pg.locator(".ac-av img").count() == 0)
    pg.set_input_files("#av-file", {"name": "x.txt", "mimeType": "text/plain", "buffer": b"halo"}); pg.wait_for_selector("#ac-st-av.bad")
    chk("foto: format salah ditolak di klien, tanpa unggah", "Format tidak didukung" in pg.inner_text("#ac-st-av") and not calls(pg, "upload"))
    pg.set_input_files("#av-file", {"name": "foto.png", "mimeType": "image/png", "buffer": png()}); pg.wait_for_selector(".ac-av img", timeout=10000)
    up = calls(pg, "upload")
    chk("foto: diunggah ke bucket privat avatars, folder user sendiri, JPEG < 1 MB", len(up) == 1 and up[0][1] == "avatars" and re.fullmatch(r"u1/\d+\.jpg", up[0][2]) and up[0][3]["contentType"] == "image/jpeg" and up[0][3]["upsert"] is False and 0 < up[0][4] < 1048576, up)
    pa = [c for c in calls(pg, "update:profiles") if "avatar_path" in c[1]]
    chk("foto: profiles.avatar_path diperbarui ke path yang sama", len(pa) == 1 and pa[0][1]["avatar_path"] == up[0][2], pa)
    chk("foto: tampil memakai signed URL + alt, tombol berubah jadi Ubah/Hapus", "p=" in pg.get_attribute(".ac-av img", "src") and "Foto profil" in pg.get_attribute(".ac-av img", "alt") and "Ubah foto" in pg.inner_text("#av-pick") and pg.locator("#av-rm").count() == 1)
    pg.click("#av-rm"); chk("foto: hapus meminta konfirmasi dulu", "Yakin" in pg.inner_text("#av-rm") and not [c for c in calls(pg, "update:profiles") if c[1].get("avatar_path") is None and "avatar_path" in c[1]])
    pg.click("#av-rm"); pg.wait_for_function("document.querySelectorAll('.ac-av img').length===0")
    rm = calls(pg, "remove")
    chk("foto: hapus -> avatar_path null, berkas dihapus dari bucket, kembali ke inisial", rm and rm[-1][2] == [up[0][2]] and pg.inner_text(".ac-av").strip() == "R" and "Unggah foto" in pg.inner_text("#av-pick"), rm)
    chk("foto: tanpa galat JS", not errs, errs); pg.close()
    pg, errs = page(b, 1280, 900, "window.__NP='missing';window.__AV='ready';window.__AVFAIL='up'")
    pg.wait_for_selector("#av-pick"); pg.set_input_files("#av-file", {"name": "foto.png", "mimeType": "image/png", "buffer": png()}); pg.wait_for_selector("#ac-st-av.bad")
    chk("foto: unggah gagal -> alasan jelas (izin) + kode, tombol aktif lagi, profil tidak diubah", "tidak punya izin" in pg.inner_text("#ac-st-av") and "403" in pg.inner_text("#ac-st-av") and not pg.is_disabled("#av-pick") and not [c for c in calls(pg, "update:profiles") if "avatar_path" in c[1]]); pg.close()
    pg, errs = page(b, 1280, 900, "window.__NP='missing';window.__AV='ready';window.__AVFAIL='db'")
    pg.wait_for_selector("#av-pick"); pg.set_input_files("#av-file", {"name": "foto.png", "mimeType": "image/png", "buffer": png()}); pg.wait_for_selector("#ac-st-av.bad")
    chk("foto: simpan ke profil gagal (42501) -> alasan jelas + kode, berkas baru dibersihkan", "izin kolom" in pg.inner_text("#ac-st-av") and "42501" in pg.inner_text("#ac-st-av") and len(calls(pg, "remove")) == 1 and calls(pg, "remove")[0][2] == [calls(pg, "upload")[0][2]]); pg.close()
    pg, errs = page(b, 390, 844, "window.__NP='missing';window.__AV='ready';PROFILE_AV=1")
    pg.wait_for_selector("#av-pick"); chk("foto: [ponsel] tombol unggah muat, tanpa scroll samping", pg.evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth+1") and pg.evaluate("document.querySelector('#av-pick').getBoundingClientRect().height>=40")); pg.close()
    # ---------- galat simpan profil ----------
    pg, errs = page(b, 1280, 900, "window.__NP='missing';window.__FAILSAVE=true")
    pg.fill("#p-name", "Nama Lain"); pg.click("#p-go"); pg.wait_for_selector("#ac-st-prof.bad")
    chk("simpan gagal -> pesan galat inline, tombol aktif lagi untuk mencoba ulang", "Gagal menyimpan" in pg.inner_text("#ac-st-prof") and not pg.is_disabled("#p-go") and "Rani Uji" in pg.inner_text("#ac-hero"))
    pg.close()
    # ---------- email menunggu konfirmasi dari server ----------
    pg, errs = page(b, 1280, 900, "window.__NP='missing';window.__NEWEMAIL='tunggu@x.id'")
    chk("muat ulang: email baru yang menunggu konfirmasi tetap tampil (dari server)", "tunggu@x.id" in pg.inner_text("#ac-email") and pg.locator("#em-resend").count() == 1); pg.close()
    # ---------- responsif ----------
    for vw, vh, tag in ((1280, 900, "desktop"), (1024, 800, "laptop kecil"), (768, 900, "tablet"), (390, 844, "ponsel"), (320, 640, "ponsel kecil")):
        pg, errs = page(b, vw, vh, "window.__NP='ok';window.__NPROW=null")
        pg.wait_for_selector("#ac-f-notif")
        ovf = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        chk(f"[{tag}] tanpa scroll horizontal", ovf <= 1, ovf)
        small = pg.evaluate("[...document.querySelectorAll('.ac button:not(.ac-link), .ac input:not([type=checkbox]), .ac-sw')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<40).map(e=>e.className+e.id)")
        chk(f"[{tag}] target sentuh >= 40px", not small, small)
        if vw <= 720:
            cols = pg.evaluate("getComputedStyle(document.querySelector('.ac-grid')).gridTemplateColumns.split(' ').length")
            chk(f"[{tag}] form satu kolom", cols == 1, cols)
        else:
            cols = pg.evaluate("getComputedStyle(document.querySelector('.ac-grid')).gridTemplateColumns.split(' ').length")
            chk(f"[{tag}] form dua kolom", cols == 2, cols)
        pg.screenshot(path=os.environ.get("SHOT", "/tmp") + "/akun-%s.png" % tag.replace(" ", "-"), full_page=True); pg.close()
    b.close()
print(f"\n{ok_n} lulus, {bad_n} gagal"); sys.exit(1 if bad_n else 0)
