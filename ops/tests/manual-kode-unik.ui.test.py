# Uji UI pembayaran manual rekening bank: (1) checkout -> halaman pembayaran, (2) rekening + kode unik + unggah bukti WAJIB + "Saya sudah bayar",
# (3) kegagalan tiap tahap menampilkan alasan, (4) antrean + bukti + form rekening di admin, (5) form verifikasi (nominal diterima).
# Backend ditiru di browser (window.supabase stub) hanya untuk antarmuka; logika data diuji di manual-whatsapp-payment.test.sql.
import os, sys, json, re, struct, zlib, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "editor-isi.ui.test.py"), encoding="utf-8").read()
head = src.split("ok_n = bad_n = 0")[0].replace('p = "/editor.html" if p == "/editor" else p', 'p = "/editor.html" if p == "/editor" else "/preview.html" if p == "/preview" else "/pembayaran.html" if p == "/pembayaran" else p')
__file__ = os.path.join(HERE, "x.py")
exec(head)
ES = "bbbb2222-2222-2222-2222-222222222222"
COMPLETE = re.search(r'COMPLETE = "(.*)"\n', open(os.path.join(HERE, "checkout.ui.test.py"), encoding="utf-8").read()).group(1)
WA = "6285819544948"; ORDER = "NM261201000001ABCDE"
CONFIG_JS = open(os.path.join(ROOT, "assets", "config.js"), encoding="utf-8").read()
def png():
    raw = b"".join(b"\x00" + b"\xff\x00\x00" * 4 for _ in range(4))
    ch = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", 4, 4, 8, 2, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw)) + ch(b"IEND", b"")
PNG = png()
def stub():
    s = STUB.replace("event_date:null,content:{},updated_at:'2020-01-01T00:00:00Z',moderation:null,public_url:null,expires_at:null,theme_key:null}};", "event_date:'2027-01-10',content:" + COMPLETE + ",updated_at:'2020-01-01T00:00:00Z',moderation:null,public_url:null,expires_at:null,theme_key:null}};")
    pay = "{order_id:'%s',status:'pending',amount:79000,plan_id:'essential',plan_name:'Essential',duration_days:90,experience:'2d',paid_at:null,expires_at:'2099-12-02T14:00:00Z',payment_type:null,invoice_number:'INV-UJI-1',redirect_url:null,invitation:{id:'%s',title:'Undangan Wedding',slug:'uji-es',status:'menunggu_pembayaran',public_url:null,expires_at:null,published_at:null}}" % (ORDER, ES)
    rpcs = r"""
  var SS=function(k){return sessionStorage.getItem(k)};
  if(n==='request_manual_payment')return Promise.resolve({data:{ok:true,reuse:false,order_id:'%(o)s',amount:79000,plan_id:'essential',plan_name:'Essential',duration_days:90,experience:'2d',expires_at:'2099-12-02T14:00:00Z',title:'Undangan Wedding',unique_code:123,transfer_amount:78877},error:null});
  if(n==='my_manual_payment'){if(SS('__rpcmissing'))return Promise.reject(new Error('x'));var code=SS('__nocode')?null:123;return Promise.resolve({data:{order_id:'%(o)s',amount:79000,unique_code:code,transfer_amount:79000-(code||0),claimed_at:SS('__claimed')?'2026-12-01T10:00:00Z':null,has_proof:!!SS('__claimed'),expires_at:SS('__claimed')?'2099-12-03T10:00:00Z':'2099-12-02T14:00:00Z',
    account:SS('__noacct')?null:{bank:'BCA',number:'1234 5678 90',holder:'Nusa Mora Digital',note:'Transfer sesuai nominal'}},error:null})}
  if(n==='claim_manual_payment'){window.__claims=(window.__claims||0)+1;var m=SS('__claim')||'ok';if(m==='closed')return Promise.resolve({data:{ok:false,error:'status_bukan_menunggu'},error:null});if(m==='rpcerr')return Promise.resolve({data:null,error:{message:'rate limit',code:'P0001'}});sessionStorage.setItem('__claimed','1');return Promise.resolve({data:{ok:true,order_id:a.p_order,claimed_at:'2026-12-01T10:00:00Z',expires_at:'2099-12-03T10:00:00Z',old_proof:SS('__old')||null},error:null})}
  if(n==='my_payment')return Promise.resolve({data:%(p)s,error:null});""" % {"o": ORDER, "p": pay}
    s = s.replace("  return Promise.resolve({data:null,error:null})},", rpcs + "\n  return Promise.resolve({data:null,error:null})},", 1)
    s += r"""
(function(){var cc=window.supabase.createClient;window.supabase.createClient=function(){var c=cc.apply(this,arguments);
 c.auth.getUser=function(){return Promise.resolve({data:{user:{id:'u1',email:'uji@uji.test'}}})};
 c.storage={from:function(b){return{upload:function(p,blob,o){window.__calls.push(['upload',[b,p,o&&o.contentType,blob&&blob.size]]);var m=sessionStorage.getItem('__up')||'ok';
   if(m==='rls')return Promise.resolve({data:null,error:{message:'new row violates row-level security policy',statusCode:'403'}});if(m==='net')return Promise.reject(new TypeError('Failed to fetch'));return Promise.resolve({data:{path:p},error:null})},
  remove:function(a){window.__calls.push(['remove',[b,a]]);return Promise.resolve({data:[],error:null})}}}};return c}})();"""
    return s
ST = stub()
ok_n = bad_n = 0
def chk(n, c, d=""):
    global ok_n, bad_n
    if c: ok_n += 1; print("PASS", n)
    else: bad_n += 1; print("FAIL", n, d)
def strip_sri(ctx):
    def h(route):
        if route.request.resource_type != "document": return route.fallback()
        r = route.fetch(); route.fulfill(response=r, body=re.sub(r'\s+integrity="[^"]*"', "", r.text()))
    ctx.route("**/*", h)
def mk(b, st, vw=1280, ss=None):
    ctx = b.new_context(viewport={"width": vw, "height": 900}); strip_sri(ctx); pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/supabase.js", lambda r: r.fulfill(status=200, content_type="text/javascript", body=st))
    pg.route("**/assets/config.js*", lambda r: r.fulfill(status=200, content_type="text/javascript", body=CONFIG_JS + ";window.NM_CONFIG=window.NM_CONFIG||{};window.NM_CONFIG.PAYMENT_WHATSAPP='%s';" % WA))
    pg.route("**/fonts.googleapis.com/**", lambda r: r.abort()); pg.route("**/fonts.gstatic.com/**", lambda r: r.abort())
    for k, v in (ss or {}).items(): pg.add_init_script("if(!sessionStorage.getItem('__init_%s')){sessionStorage.setItem('%s','%s');sessionStorage.setItem('__init_%s','1')}" % (k, k, v, k))
    return ctx, pg, errs
def pay_page(b, vw=1280, ss=None):
    ctx, pg, errs = mk(b, ST, vw, ss); pg.goto(BASE + "/pembayaran?order_id=" + ORDER); pg.wait_for_selector("text=/Menunggu (Pembayaran|Verifikasi)/"); pg.wait_for_selector("#chk"); return ctx, pg, errs
def calls(pg, n): return [c[1] for c in pg.evaluate("window.__calls") if c[0] == n]
def pick(pg, name="bukti.png", mime="image/png", buf=PNG): pg.set_input_files("#pf", files=[{"name": name, "mimeType": mime, "buffer": buf}])
with sync_playwright() as pw:
    b = pw.chromium.launch()
    # 1. checkout -> halaman pembayaran
    ctx, pg, errs = mk(b, ST); pg.goto(BASE + "/preview?id=" + ES); pg.wait_for_selector("#stage"); pg.locator("#pub-b").click(); pg.wait_for_selector("#pay-go")
    dl = pg.inner_text("#fdlg")
    chk("checkout: tombol 'Lanjut ke pembayaran' (bukan WhatsApp) dan penjelasan rekening", pg.inner_text("#pay-go").strip() == "Lanjut ke pembayaran" and "halaman pembayaran berisi rekening" in dl, dl)
    pg.locator("#pay-go").click(); pg.wait_for_url("**/pembayaran?order_id=" + ORDER, timeout=8000)
    chk("checkout: setelah pesanan dibuat langsung diarahkan ke /pembayaran?order_id=", ("order_id=" + ORDER) in pg.url, pg.url); ctx.close()
    # 2. halaman pembayaran: rekening + nominal + bukti wajib
    for vw, tag in ((1280, "desktop"), (390, "ponsel")):
        ctx, pg, errs = pay_page(b, vw); body = pg.inner_text("body")
        chk(f"[{tag}] rekening tampil: bank, nomor, atas nama, catatan", all(k in body for k in ["BCA", "1234 5678 90", "Nusa Mora Digital", "Transfer sesuai nominal"]), body[:700])
        chk(f"[{tag}] nominal transfer Rp78.877 + rincian tagihan Rp79.000 dan kode unik -Rp123", "Nominal transfer" in body and "Rp78.877" in body and "Rp79.000" in body and "-Rp123" in body, body)
        cp = pg.evaluate("[...document.querySelectorAll('[data-cp]')].map(b=>b.dataset.cp)")
        chk(f"[{tag}] tombol Salin: nomor rekening tanpa spasi dan nominal tanpa 'Rp'", cp == ["1234567890", "78877"], cp)
        chk(f"[{tag}] bukti transfer WAJIB: tombol 'Saya sudah bayar' nonaktif sebelum berkas dipilih", pg.is_disabled("#paid") and "wajib" in body, body)
        chk(f"[{tag}] tombol WhatsApp tetap ada sebagai bantuan", pg.locator("a:has-text('Butuh bantuan? WhatsApp')").count() == 1)
        chk(f"[{tag}] tanpa scroll horizontal", pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
        chk(f"[{tag}] tanpa galat JS", not errs, errs); ctx.close()
    # 3. format salah -> ditolak, tombol tetap nonaktif
    ctx, pg, errs = pay_page(b); pick(pg, "x.txt", "text/plain", b"abc")
    chk("berkas bukan gambar ditolak dengan alasan; tombol tetap nonaktif", "Format tidak didukung" in pg.inner_text("#pe") and pg.is_disabled("#paid"), pg.inner_text("#pe")); ctx.close()
    # 4. alur sukses: unggah -> klaim -> Menunggu Verifikasi
    ctx, pg, errs = pay_page(b); pick(pg)
    chk("memilih gambar: pratinjau tampil dan tombol 'Saya sudah bayar' aktif", pg.is_visible("#pp") and not pg.is_disabled("#paid"))
    pg.click("#paid"); pg.wait_for_selector("text=Menunggu Verifikasi", timeout=8000)
    up, cl = calls(pg, "upload"), calls(pg, "claim_manual_payment")
    chk("unggah ke bucket privat payment-proofs, JPEG, path <uid>/<order>/<ts>.jpg, <= 2 MB", len(up) == 1 and up[0][0] == "payment-proofs" and re.fullmatch(r"u1/%s/\d+\.jpg" % ORDER, up[0][1]) and up[0][2] == "image/jpeg" and up[0][3] <= 2 * 1048576, up)
    chk("klaim memakai path yang sama dengan berkas yang diunggah", len(cl) == 1 and cl[0] == {"p_order": ORDER, "p_proof": up[0][1]}, cl)
    body = pg.inner_text("body")
    chk("setelah klaim: 'Menunggu Verifikasi', nominal tetap tampil, BUKAN status lunas", "Rp78.877" in body and "Pembayaran berhasil" not in body and "terverifikasi" in body, body[:400])
    chk("setelah klaim: tombol Batalkan pesanan disembunyikan, Ganti bukti tersedia", pg.locator("#cnl").count() == 0 and "Ganti bukti transfer" in body)
    chk("alur sukses tanpa galat JS", not errs, errs)
    # ganti bukti -> bukti lama dihapus (pembersihan)
    pg.evaluate("sessionStorage.setItem('__old','u1/%s/111.jpg')" % ORDER); pg.click("summary"); pick(pg); pg.click("#paid"); pg.wait_for_function("window.__calls.filter(c => c[0] === 'claim_manual_payment').length === 2", timeout=8000)
    pg.wait_for_function("window.__calls.some(c => c[0] === 'remove')", timeout=5000)
    chk("ganti bukti: bukti lama yang tidak terpakai dihapus", calls(pg, "remove")[-1] == ["payment-proofs", ["u1/%s/111.jpg" % ORDER]], calls(pg, "remove")); ctx.close()
    # 5. kegagalan: tiap tahap menampilkan alasan
    ctx, pg, errs = pay_page(b, ss={"__up": "rls"}); pick(pg); pg.click("#paid"); pg.wait_for_function("document.querySelector('#pe').innerText.length > 0")
    m = pg.inner_text("#pe")
    chk("gagal tahap unggah (RLS 403): alasan jelas + kode, klaim tidak dipanggil, tombol aktif lagi", "Unggah bukti ditolak" in m and "kode: 403" in m and not calls(pg, "claim_manual_payment") and not pg.is_disabled("#paid"), m); ctx.close()
    ctx, pg, errs = pay_page(b, ss={"__up": "net"}); pick(pg); pg.click("#paid"); pg.wait_for_function("document.querySelector('#pe').innerText.length > 0")
    chk("gagal jaringan saat unggah: pesan 'Tidak bisa terhubung'", "Tidak bisa terhubung" in pg.inner_text("#pe"), pg.inner_text("#pe")); ctx.close()
    ctx, pg, errs = pay_page(b, ss={"__claim": "closed"}); pick(pg); pg.click("#paid"); pg.wait_for_function("document.querySelector('#pe').innerText.length > 0")
    m = pg.inner_text("#pe"); rm = calls(pg, "remove"); up = calls(pg, "upload")
    chk("klaim ditolak server (pesanan tidak menunggu): alasan jelas", "sudah tidak menunggu pembayaran" in m, m)
    chk("klaim gagal: berkas yang baru diunggah dibersihkan (tidak yatim)", len(rm) == 1 and rm[0] == ["payment-proofs", [up[0][1]]], rm); ctx.close()
    ctx, pg, errs = pay_page(b, ss={"__claim": "rpcerr"}); pick(pg); pg.click("#paid"); pg.wait_for_function("document.querySelector('#pe').innerText.length > 0")
    chk("galat RPC klaim: pesan tahap simpan + kode", "Gagal mencatat" in pg.inner_text("#pe") and "P0001" in pg.inner_text("#pe"), pg.inner_text("#pe")); ctx.close()
    # 6. cadangan: rekening belum diisi / fungsi belum ada -> tampilan WhatsApp lama
    for k, ss in (("rekening belum diisi admin", {"__noacct": "1"}), ("fungsi my_manual_payment belum ada", {"__rpcmissing": "1"})):
        ctx, pg, errs = pay_page(b, ss=ss); body = pg.inner_text("body")
        chk(f"cadangan ({k}): tombol 'Bayar via WhatsApp', tanpa kolom unggah bukti", pg.locator("a:has-text('Bayar via WhatsApp')").count() == 1 and pg.locator("#pf").count() == 0 and "Rp79.000" in body, body[:300])
        chk(f"cadangan ({k}): tanpa galat JS", not errs, errs); ctx.close()
    b.close()

# --- admin: memakai harness uji admin-transaksi ---
asrc = open(os.path.join(HERE, "admin-transaksi.ui.test.py"), encoding="utf-8").read()
ns = {"__file__": os.path.join(HERE, "admin-transaksi.ui.test.py")}
exec(asrc.split("ok_n = bad_n = 0")[0], ns)
ABASE, ASTUB = ns["BASE"], ns["STUB"]
Q = "[{order_id:'NM2',invoice_id:'v2',amount:79000,unique_code:123,transfer_amount:78877,claimed_at:'2026-12-01T10:00:00Z',has_proof:true,plan_id:'essential',created_at:'2026-12-01T03:00:00Z',expires_at:'2026-12-03T10:00:00Z',title:'Undangan Budi',slug:'budi',email:'budi@uji.test',name:'Budi',whatsapp:'0812'},{order_id:'NM9',invoice_id:'v9',amount:79000,unique_code:456,transfer_amount:78544,claimed_at:null,has_proof:false,plan_id:'essential',created_at:'2026-12-01T04:00:00Z',expires_at:'2026-12-02T04:00:00Z',title:'Undangan Sari',slug:'sari',email:'sari@uji.test',name:'Sari',whatsapp:null}]"
def astub(info, acct="{bank_name:'BCA',account_number:'1234 5678 90',account_holder:'Nusa Mora Digital',note:'Transfer sesuai nominal'}"):
    s = ASTUB.replace("  if(n==='admin_transaction_note')return ok();", """  if(n==='admin_manual_info')return %s;
  if(n==='admin_manual_pending')return ok(%s);
  if(n==='admin_payment_account_get')return ok(%s);
  if(n==='admin_payment_account_set'){if(window.__aerr)return err(window.__aerr);window.__set=a;return ok({ok:true})}
  if(n==='admin_manual_verify'){if(window.__verr)return err(window.__verr);return ok({result:'applied',status:'paid'})}
  if(n==='admin_transaction_note')return ok();""" % (info, Q, acct), 1)
    s = s.replace("storage:{from:function(){return{}}},", "storage:{from:function(b){return{createSignedUrl:function(p,t){window.__calls.push(['sign',[b,p,t]]);return window.__signerr?Promise.resolve({data:null,error:{message:'denied'}}):Promise.resolve({data:{signedUrl:'/signed/'+p},error:null})}}}},", 1)
    return s
INFO = "ok({order_id:'NM2',payment_method:'manual_whatsapp',status:'pending',amount:79000,unique_code:123,transfer_amount:78877,claimed_at:'2026-12-01T10:00:00Z',proof_path:'u1/NM2/1.jpg',expires_at:'2026-12-03T10:00:00Z'})"
def apage(b, st, perms=None, pre=""):
    ctx = b.new_context(viewport={"width": 1280, "height": 900}); strip_sri(ctx); errs = []; pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/supabase-js@*/**", lambda r: r.fulfill(status=200, content_type="text/javascript", body=st))
    pg.route("**/fonts.googleapis.com/**", lambda r: r.abort()); pg.route("**/fonts.gstatic.com/**", lambda r: r.abort())
    pg.route("**/signed/**", lambda r: r.fulfill(status=200, content_type="image/png", body=PNG))
    if perms: pg.add_init_script("sessionStorage.setItem('__perms', %s)" % json.dumps(json.dumps(perms)))
    if pre: pg.add_init_script(pre)
    return ctx, pg, errs
def go_manual(pg):
    pg.goto(ABASE + "/admin#transactions"); pg.wait_for_selector("[data-tab=manual]"); pg.click("[data-tab=manual]"); pg.wait_for_selector("text=Pesanan pembayaran manual yang menunggu")
with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx, pg, errs = apage(b, astub(INFO)); go_manual(pg); t = pg.inner_text("#view")
    chk("admin antrean: dua pesanan; yang 'Sudah bayar' di atas, nominal transfer tebal", pg.locator("#view tbody tr").count() == 2 and pg.locator("#view tbody tr").first.inner_text().find("Rp78.877") > -1 and "Sudah bayar" in pg.locator("#view tbody tr").first.inner_text(), t)
    chk("admin antrean: rincian tagihan - kode unik, 'Ada bukti', pelanggan, batas bayar", "tagihan Rp79.000" in t and "kode Rp123" in t and "Ada bukti" in t and "Budi" in t and "budi@uji.test" in t and "Belum bayar" in t, t)
    chk("admin antrean: ringkasan 1 sudah bayar, 1 belum bayar", re.search(r"Sudah bayar, perlu dicek\s*1", t) is not None and re.search(r"Belum bayar\s*1", t) is not None, t)
    chk("admin antrean: tautan 'Buka & verifikasi' menuju detail invoice", pg.locator("a:has-text('Buka & verifikasi')").first.get_attribute("href") == "#transactions:all:v2")
    chk("admin: kartu rekening menampilkan bank, nomor, atas nama", all(k in t for k in ["BCA", "1234 5678 90", "Nusa Mora Digital"]), t)
    pg.click("[data-acc]"); pg.wait_for_selector("#ff-bank_name")
    chk("admin: form rekening terisi data saat ini", pg.input_value("#ff-bank_name") == "BCA" and pg.input_value("#ff-account_number") == "1234 5678 90" and pg.input_value("#ff-account_holder") == "Nusa Mora Digital")
    pg.fill("#ff-bank_name", "BRI"); pg.fill("#ff-account_number", "9876 5432 10"); pg.click("#f-save"); pg.wait_for_function("window.__set")
    chk("admin: simpan rekening memanggil admin_payment_account_set dengan nilai baru", pg.evaluate("window.__set") == {"p_bank": "BRI", "p_number": "9876 5432 10", "p_holder": "Nusa Mora Digital", "p_note": "Transfer sesuai nominal"}, pg.evaluate("window.__set"))
    chk("admin antrean: tanpa galat JS", not errs, errs); ctx.close()
    ctx, pg, errs = apage(b, astub(INFO), pre="window.__aerr='nomor_rekening_tidak_valid';"); go_manual(pg); pg.click("[data-acc]"); pg.wait_for_selector("#ff-bank_name"); pg.click("#f-save")
    pg.wait_for_function("document.querySelector('#fe').innerText.length > 0"); m = pg.inner_text("#fe")
    chk("admin: galat server rekening dipetakan ke bahasa Indonesia, form tetap terbuka", "Nomor rekening hanya angka" in m and "nomor_rekening_tidak_valid" not in m and pg.locator("#fdlg[open]").count() == 1, m); ctx.close()
    ctx, pg, errs = apage(b, astub(INFO, "{bank_name:'',account_number:'',account_holder:'',note:''}")); go_manual(pg); t = pg.inner_text("#view")
    chk("admin: rekening kosong -> peringatan pembeli hanya melihat WhatsApp + tombol 'Isi rekening'", "Rekening belum diisi" in t and pg.locator("[data-acc]").inner_text().strip() == "Isi rekening", t); ctx.close()
    ctx, pg, errs = apage(b, astub(INFO), perms=["dashboard.read", "transactions.read"]); go_manual(pg)
    chk("admin: izin baca saja tidak melihat tombol ubah rekening", pg.locator("[data-acc]").count() == 0); ctx.close()
    # detail: klaim + bukti
    ctx, pg, errs = apage(b, astub(INFO)); pg.goto(ABASE + "/admin#transactions"); pg.wait_for_selector("#tb tr.row"); pg.locator("#tb tr.row").nth(1).click(); pg.wait_for_selector("#mx .card"); pg.wait_for_selector("img.prf")
    t = pg.inner_text("#mx"); sg = calls(pg, "sign")
    chk("admin detail: nominal yang harus masuk, status klaim 'Sudah bayar', batas bayar", "Rp78.877" in t and "tagihan Rp79.000" in t and 'menekan "Sudah bayar"' in t, t)
    chk("admin detail: bukti dimuat lewat URL bertanda tangan 5 menit dari bucket privat", sg == [["payment-proofs", "u1/NM2/1.jpg", 300]] and pg.locator("img.prf").get_attribute("src") == "/signed/u1/NM2/1.jpg", sg)
    chk("admin detail: pengingat bukti hanya pendukung, cek mutasi", "mutasi bank" in t or "mutasi bank" in pg.inner_text("#prf"))
    pg.click("[data-mv]"); pg.wait_for_selector("#ff-received"); pg.fill("#ff-received", "78877"); pg.fill("#ff-note", "BCA 1 Des a.n. Budi"); pg.click("#f-save"); pg.wait_for_function("document.querySelector('#toasts').innerText.includes('Tersimpan')")
    chk("admin detail: verifikasi tetap membawa p_received=78877 (angka)", calls(pg, "admin_manual_verify")[-1] == {"p_order": "NM2", "p_note": "BCA 1 Des a.n. Budi", "p_received": 78877}, calls(pg, "admin_manual_verify"))
    chk("admin detail: tanpa galat JS", not errs, errs); ctx.close()
    ctx, pg, errs = apage(b, astub(INFO), pre="window.__signerr=1;"); pg.goto(ABASE + "/admin#transactions"); pg.wait_for_selector("#tb tr.row"); pg.locator("#tb tr.row").nth(1).click(); pg.wait_for_selector("#prf"); pg.wait_for_function("document.querySelector('#prf').innerText.includes('tidak bisa dimuat')")
    chk("admin detail: bukti gagal dimuat -> pesan jelas dengan alasan", "denied" in pg.inner_text("#prf"), pg.inner_text("#prf")); ctx.close()
    # pesanan manual tanpa bukti
    ctx, pg, errs = apage(b, astub(INFO.replace("proof_path:'u1/NM2/1.jpg'", "proof_path:null").replace("claimed_at:'2026-12-01T10:00:00Z'", "claimed_at:null"))); pg.goto(ABASE + "/admin#transactions"); pg.wait_for_selector("#tb tr.row"); pg.locator("#tb tr.row").nth(1).click(); pg.wait_for_selector("#mx .card")
    t = pg.inner_text("#mx")
    chk("admin detail: belum klaim -> 'Belum menekan Sudah bayar' dan 'Belum ada bukti transfer'", "Belum menekan" in t and "Belum ada bukti transfer" in t and pg.locator("img.prf").count() == 0, t); ctx.close()
    b.close()
print(f"\n{ok_n} lulus, {bad_n} gagal"); sys.exit(1 if bad_n else 0)
