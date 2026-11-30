# Uji UI kode unik pembayaran manual WhatsApp: (1) checkout pelanggan, (2) halaman /pembayaran, (3) form verifikasi admin.
# Backend ditiru di browser (window.supabase stub) hanya untuk antarmuka; logika data diuji di manual-whatsapp-payment.test.sql.
import os, sys, json, re, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__))
# --- bagian pelanggan: memakai harness uji checkout (stub editor-isi) ---
src = open(os.path.join(HERE, "editor-isi.ui.test.py"), encoding="utf-8").read()
head = src.split("ok_n = bad_n = 0")[0].replace('p = "/editor.html" if p == "/editor" else p', 'p = "/editor.html" if p == "/editor" else "/preview.html" if p == "/preview" else "/pembayaran.html" if p == "/pembayaran" else p')
__file__ = os.path.join(HERE, "x.py")
exec(head)
ES = "bbbb2222-2222-2222-2222-222222222222"
csrc = open(os.path.join(HERE, "checkout.ui.test.py"), encoding="utf-8").read()
COMPLETE = re.search(r'COMPLETE = "(.*)"\n', csrc).group(1)
WA = "6285819544948"
CONFIG_JS = open(os.path.join(ROOT, "assets", "config.js"), encoding="utf-8").read()
ORDER = "NM261201000001ABCDE"
def stub(code, paynow=True):
    s = STUB.replace("event_date:null,content:{},updated_at:'2020-01-01T00:00:00Z',moderation:null,public_url:null,expires_at:null,theme_key:null}};", "event_date:'2027-01-10',content:" + COMPLETE + ",updated_at:'2020-01-01T00:00:00Z',moderation:null,public_url:null,expires_at:null,theme_key:null}};")
    mp = "{ok:true,reuse:false,order_id:'%s',amount:79000,plan_id:'essential',plan_name:'Essential',duration_days:90,experience:'2d',expires_at:'2026-12-02T14:00:00Z',title:'Undangan Wedding'%s}" % (ORDER, (",unique_code:%d,transfer_amount:%d" % (code, 79000 - code)) if code else "")
    mine = "{order_id:'%s',amount:79000,unique_code:%d,transfer_amount:%d}" % (ORDER, code, 79000 - code) if code else "{error:'tidak_ditemukan'}"
    pay = "{order_id:'%s',status:'pending',amount:79000,plan_id:'essential',plan_name:'Essential',duration_days:90,experience:'2d',paid_at:null,expires_at:'2099-12-02T14:00:00Z',payment_type:null,invoice_number:'INV-UJI-1',redirect_url:null,invitation:{id:'%s',title:'Undangan Wedding',slug:'uji-es',status:'menunggu_pembayaran',public_url:null,expires_at:null,published_at:null}}" % (ORDER, ES)
    s = s.replace("  return Promise.resolve({data:null,error:null})},", "  if(n==='request_manual_payment')return Promise.resolve({data:%s,error:null});\n  if(n==='my_manual_payment')return %s;\n  if(n==='my_payment')return Promise.resolve({data:%s,error:null});\n  return Promise.resolve({data:null,error:null})}," % (mp, ("Promise.resolve({data:%s,error:null})" % mine) if paynow else "Promise.reject(new Error('x'))", pay), 1)
    return s
def strip_sri(ctx):
    # stub supabase-js menggantikan berkas CDN, jadi atribut integrity (SRI) dilepas hanya untuk uji ini
    def h(route):
        if route.request.resource_type != "document": return route.fallback()
        r = route.fetch(); body = re.sub(r'\s+integrity="[^"]*"', "", r.text()); route.fulfill(response=r, body=body)
    ctx.route("**/*", h)
ok_n = bad_n = 0
def chk(n, c, d=""):
    global ok_n, bad_n
    if c: ok_n += 1; print("PASS", n)
    else: bad_n += 1; print("FAIL", n, d)
def mk(b, st, vw=1280):
    ctx = b.new_context(viewport={"width": vw, "height": 900}); strip_sri(ctx); pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/supabase.js", lambda r: r.fulfill(status=200, content_type="text/javascript", body=st))
    pg.route("**/assets/config.js*", lambda r: r.fulfill(status=200, content_type="text/javascript", body=CONFIG_JS + ";window.NM_CONFIG=window.NM_CONFIG||{};window.NM_CONFIG.PAYMENT_WHATSAPP='%s';" % WA))
    pg.route("**/fonts.googleapis.com/**", lambda r: r.abort()); pg.route("**/fonts.gstatic.com/**", lambda r: r.abort())
    return ctx, pg, errs
def wa_text(pg):
    href = pg.locator("a:has-text('Bayar via WhatsApp')").first.get_attribute("href")
    return href, urllib.parse.unquote(href.split("text=", 1)[1])
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for vw, tag in ((1280, "desktop"), (390, "ponsel")):
        # 1. checkout dengan kode unik 123
        ctx, pg, errs = mk(b, stub(123), vw); pg.goto(BASE + "/preview?id=" + ES); pg.wait_for_selector("#stage"); pg.locator("#pub-b").click(); pg.wait_for_selector("#pay-go")
        pg.locator("#pay-go").click(); pg.wait_for_selector("text=Pesanan dibuat"); dl = pg.inner_text("#fdlg")
        chk(f"[{tag}] checkout: nominal transfer Rp78.877 tampil menonjol", "Nominal transfer" in dl and "Rp78.877" in dl, dl)
        chk(f"[{tag}] checkout: tagihan Rp79.000 dan kode unik -Rp123 tampil", "Rp79.000" in dl and "-Rp123" in dl and "Kode unik" in dl, dl)
        chk(f"[{tag}] checkout: penjelasan transfer tepat dan tidak membayar lebih", "Transfer tepat Rp78.877" in dl and "tidak membayar lebih" in dl, dl)
        chk(f"[{tag}] checkout: bukti transfer opsional, bukan wajib", "bukti transfer boleh dilampirkan" in dl and "kirim bukti transfer di chat yang sama" not in dl, dl)
        href, t = wa_text(pg)
        chk(f"[{tag}] pesan WhatsApp memuat tagihan, nominal transfer dan kode unik", href.startswith("https://wa.me/" + WA) and "No. pesanan: " + ORDER in t and "Total tagihan: Rp79.000" in t and "Nominal transfer: Rp78.877" in t and "kode unik Rp123" in t, t)
        chk(f"[{tag}] tanpa galat JS", not errs, errs); ctx.close()
    # 1b. checkout tanpa kode unik (pesanan lama / migrasi belum dijalankan): tampilan lama
    ctx, pg, errs = mk(b, stub(0)); pg.goto(BASE + "/preview?id=" + ES); pg.wait_for_selector("#stage"); pg.locator("#pub-b").click(); pg.wait_for_selector("#pay-go"); pg.locator("#pay-go").click(); pg.wait_for_selector("text=Pesanan dibuat")
    dl = pg.inner_text("#fdlg"); href, t = wa_text(pg)
    chk("tanpa kode: tampil Total Rp79.000, tanpa baris nominal transfer", "Total" in dl and "Rp79.000" in dl and "Nominal transfer" not in dl and "Kode unik" not in dl, dl)
    chk("tanpa kode: pesan WhatsApp memakai format lama 'Total: Rp79.000'", "Total: Rp79.000" in t and "Nominal transfer" not in t and "Total tagihan" not in t, t); ctx.close()
    # 2. halaman /pembayaran
    for vw, tag in ((1280, "desktop"), (390, "ponsel")):
        ctx, pg, errs = mk(b, stub(123), vw); pg.goto(BASE + "/pembayaran?order_id=" + ORDER); pg.wait_for_selector("text=Menunggu Pembayaran"); pg.wait_for_selector("#chk")
        body = pg.inner_text("body")
        chk(f"[{tag}] /pembayaran: nominal transfer Rp78.877, kode unik dan tagihan tampil", "Nominal transfer" in body and "Rp78.877" in body and "-Rp123" in body and "Rp79.000" in body, body[:600])
        href, t = wa_text(pg)
        chk(f"[{tag}] /pembayaran: tombol WhatsApp memuat nominal transfer", "Nominal transfer: Rp78.877" in t and "Total tagihan: Rp79.000" in t, t)
        chk(f"[{tag}] /pembayaran: tanpa galat JS", not errs, errs); ctx.close()
    # 2b. my_manual_payment gagal (migrasi belum dijalankan) -> halaman tetap berfungsi tanpa kode
    ctx, pg, errs = mk(b, stub(123, paynow=False), 1280); pg.goto(BASE + "/pembayaran?order_id=" + ORDER); pg.wait_for_selector("text=Menunggu Pembayaran"); pg.wait_for_selector("#chk")
    body = pg.inner_text("body"); href, t = wa_text(pg)
    chk("/pembayaran: fungsi kode unik belum ada -> tetap tampil total Rp79.000 dan tombol WhatsApp lama", "Rp79.000" in body and "Nominal transfer" not in body and "Total: Rp79.000" in t, body[:400] + t)
    chk("/pembayaran: fallback tanpa galat JS", not errs, errs); ctx.close(); b.close()

# --- bagian admin: memakai harness uji admin-transaksi ---
asrc = open(os.path.join(HERE, "admin-transaksi.ui.test.py"), encoding="utf-8").read()
ahead = asrc.split("ok_n = bad_n = 0")[0]
ns = {"__file__": os.path.join(HERE, "admin-transaksi.ui.test.py")}
import http.server, socketserver, threading
from playwright.sync_api import sync_playwright as _sp
exec(ahead, ns)
ABASE, ASTUB = ns["BASE"], ns["STUB"]
def astub(info):
    s = ASTUB.replace("  if(n==='admin_transaction_note')return ok();", "  if(n==='admin_manual_info')return %s;\n  if(n==='admin_manual_verify'){if(window.__verr)return err(window.__verr);return ok({result:'applied',status:'paid'})}\n  if(n==='admin_transaction_note')return ok();" % info, 1)
    return s
INFO_CODE = "ok({order_id:'NM2',payment_method:'manual_whatsapp',status:'pending',amount:79000,unique_code:123,transfer_amount:78877})"
INFO_OLD = "ok({order_id:'NM2',payment_method:'manual_whatsapp',status:'pending',amount:79000,unique_code:null,transfer_amount:79000})"
INFO_MID = "ok({order_id:'NM2',payment_method:'midtrans',status:'pending',amount:79000,unique_code:null,transfer_amount:79000})"
INFO_NONE = "err('function public.admin_manual_info does not exist')"
def apage(b, st):
    ctx = b.new_context(viewport={"width": 1280, "height": 900}); strip_sri(ctx); errs = []; pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/supabase-js@*/**", lambda r: r.fulfill(status=200, content_type="text/javascript", body=st))
    pg.route("**/fonts.googleapis.com/**", lambda r: r.abort()); pg.route("**/fonts.gstatic.com/**", lambda r: r.abort())
    return ctx, pg, errs
def calls(pg, name): return [c[1] for c in pg.evaluate("window.__calls") if c[0] == name]
with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx, pg, errs = apage(b, astub(INFO_CODE)); pg.goto(ABASE + "/admin#transactions"); pg.wait_for_selector("#tb tr.row"); pg.locator("#tb tr.row").nth(1).click(); pg.wait_for_selector("[data-mv]")
    pg.click("[data-mv]"); pg.wait_for_selector("#fdlg[open]"); pg.wait_for_selector("#ff-received"); dl = pg.inner_text("#fdlg")
    chk("admin: form meminta nominal yang diterima", "Nominal yang diterima di mutasi rekening" in dl and pg.locator("#ff-received").count() == 1, dl)
    chk("admin: petunjuk memuat Rp78.877, tagihan Rp79.000 dan kode unik Rp123", "Rp78.877" in dl and "Rp79.000" in dl and "Rp123" in dl and "sama persis" in dl, dl)
    chk("admin: nominal tidak diisi sebelumnya (admin harus mengetik dari mutasi)", pg.input_value("#ff-received") == "")
    pg.fill("#ff-note", "BCA 1 Des a.n. Budi"); pg.click("#f-save")
    chk("admin: nominal kosong -> ditolak di klien, belum memanggil verifikasi", not calls(pg, "admin_manual_verify") and "Wajib diisi" in pg.inner_text("#fdlg"))
    pg.fill("#ff-received", "78877"); pg.click("#f-save"); pg.wait_for_function("document.querySelector('#toasts').innerText.includes('Tersimpan')")
    c = calls(pg, "admin_manual_verify")
    chk("admin: RPC verifikasi membawa p_order, p_note dan p_received=78877 (angka)", len(c) == 1 and c[0] == {"p_order": "NM2", "p_note": "BCA 1 Des a.n. Budi", "p_received": 78877}, c)
    chk("admin: tanpa galat JS", not errs, errs); ctx.close()
    # server menolak nominal salah -> pesan jelas dalam bahasa Indonesia
    ctx, pg, errs = apage(b, astub(INFO_CODE).replace("window.__calls=[];", "window.__calls=[];window.__verr='nominal_tidak_sesuai';", 1)); pg.goto(ABASE + "/admin#transactions"); pg.wait_for_selector("#tb tr.row"); pg.locator("#tb tr.row").nth(1).click(); pg.wait_for_selector("[data-mv]")
    pg.click("[data-mv]"); pg.wait_for_selector("#ff-received"); pg.fill("#ff-received", "79000"); pg.fill("#ff-note", "BCA 1 Des a.n. Budi"); pg.click("#f-save")
    pg.wait_for_function("document.querySelector('#fe').innerText.length > 0 || document.querySelector('#toasts').innerText.length > 0"); m = pg.inner_text("#fe") + pg.inner_text("#toasts")
    chk("admin: nominal salah ditolak server -> pesan Indonesia, bukan kode mentah", "tidak sama dengan nominal yang seharusnya masuk" in m and "nominal_tidak_sesuai" not in m, m)
    chk("admin: formulir tetap terbuka agar bisa dikoreksi", pg.locator("#fdlg[open]").count() == 1); ctx.close()
    # pesanan lama tanpa kode: form tetap meminta nominal (penuh)
    ctx, pg, errs = apage(b, astub(INFO_OLD)); pg.goto(ABASE + "/admin#transactions"); pg.wait_for_selector("#tb tr.row"); pg.locator("#tb tr.row").nth(1).click(); pg.wait_for_selector("[data-mv]")
    pg.click("[data-mv]"); pg.wait_for_selector("#ff-received"); dl = pg.inner_text("#fdlg")
    chk("admin: pesanan tanpa kode: petunjuk Rp79.000 dan 'tanpa kode unik'", "Rp79.000" in dl and "tanpa kode unik" in dl, dl); ctx.close()
    # fungsi admin_manual_info belum ada (migrasi belum dijalankan): alur lama, tanpa p_received
    ctx, pg, errs = apage(b, astub(INFO_NONE)); pg.goto(ABASE + "/admin#transactions"); pg.wait_for_selector("#tb tr.row"); pg.locator("#tb tr.row").nth(1).click(); pg.wait_for_selector("[data-mv]")
    pg.click("[data-mv]"); pg.wait_for_selector("#ff-note"); dl = pg.inner_text("#fdlg")
    chk("admin: tanpa admin_manual_info -> alur lama (tanpa kolom nominal)", pg.locator("#ff-received").count() == 0 and "nominal Rp79.000" in dl, dl)
    pg.fill("#ff-note", "BCA 1 Des a.n. Budi Rp79.000"); pg.click("#f-save"); pg.wait_for_function("document.querySelector('#toasts').innerText.includes('Tersimpan')")
    c = calls(pg, "admin_manual_verify")
    chk("admin: alur lama memanggil verifikasi tanpa p_received", len(c) == 1 and "p_received" not in c[0], c); ctx.close()
    # pesanan Midtrans: tidak membuka formulir verifikasi manual
    ctx, pg, errs = apage(b, astub(INFO_MID)); pg.goto(ABASE + "/admin#transactions"); pg.wait_for_selector("#tb tr.row"); pg.locator("#tb tr.row").nth(1).click(); pg.wait_for_selector("[data-mv]")
    pg.click("[data-mv]"); pg.wait_for_function("document.querySelector('#toasts').innerText.includes('bukan pesanan pembayaran manual') || document.querySelector('#toasts').innerText.includes('Ini bukan')")
    chk("admin: pesanan Midtrans ditolak dengan pesan jelas, formulir tidak terbuka", pg.locator("#fdlg[open]").count() == 0 and not calls(pg, "admin_manual_verify")); b.close()
print(f"\n{ok_n} lulus, {bad_n} gagal"); sys.exit(1 if bad_n else 0)
