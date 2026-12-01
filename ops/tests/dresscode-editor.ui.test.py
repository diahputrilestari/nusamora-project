# Uji UI bagian Dress Code di editor (assets/flow.js): ada untuk Essential dan Luxe, isian + palet tersimpan lewat save_invitation,
# batas 6 warna, hapus warna, dan nilai tersimpan dimuat kembali. Supabase di browser ditiru (logika data diuji di invitation-dresscode.test.sql).
import os, sys, re, json
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "editor-isi.ui.test.py"), encoding="utf-8").read()
head = src.split("ok_n = bad_n = 0")[0].replace('p = "/editor.html" if p == "/editor" else p', 'p = "/editor.html" if p == "/editor" else "/preview.html" if p == "/preview" else p')
__file__ = os.path.join(HERE, "x.py"); exec(head)
LX = "aaaa1111-1111-1111-1111-111111111111"; ES = "bbbb2222-2222-2222-2222-222222222222"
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
def page(b, inv, vw=1280, stub=None):
    ctx = b.new_context(viewport={"width": vw, "height": 900}); strip_sri(ctx); errs = []; pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/supabase.js", lambda r: r.fulfill(status=200, content_type="text/javascript", body=stub or STUB))
    pg.route("**/fonts.googleapis.com/**", lambda r: r.abort()); pg.route("**/fonts.gstatic.com/**", lambda r: r.abort())
    pg.route("**/preview?**", lambda r: r.fulfill(status=200, content_type="text/html", body="<html><body>preview</body></html>"))
    pg.goto(BASE + "/editor?id=" + inv); pg.wait_for_selector(".acb", state="attached"); return ctx, pg, errs
def saves(pg): return [c for c in pg.evaluate("window.__calls") if c[0] == "save_invitation"]
def last(pg): return saves(pg)[-1][1]["p_content"]
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for inv, tag in ((ES, "Essential"), (LX, "Luxe")):
        ctx, pg, errs = page(b, inv)
        titles = pg.evaluate("[...document.querySelectorAll('.sec .att')].map(e=>e.textContent)")
        chk(f"[{tag}] bagian 'Dress Code' ada di editor", "Dress Code" in titles, titles)
        chk(f"[{tag}] bagian muncul di navigasi samping", pg.locator("nav a[data-nv=dresscode]").count() == 1)
        pg.locator("[data-ac=dresscode]").click()
        chk(f"[{tag}] bagian terbuka dengan saklar, 5 isian, dan tombol tambah warna", pg.locator('[data-p="dresscode.enabled"]').is_visible() and pg.locator("#b-dresscode textarea, #b-dresscode input[type=text]").count() == 5 and pg.locator('[data-add=dresspal]').is_visible())
        pg.check('[data-p="dresscode.enabled"]'); pg.fill("#e-dresscode\\.title", "Earth tone"); pg.fill("#e-dresscode\\.men", "Batik"); pg.fill("#e-dresscode\\.women", "Kebaya"); pg.fill("#e-dresscode\\.avoid", "Hitam"); pg.fill("#e-dresscode\\.note", "Sopan")
        pg.click("[data-add=dresspal]"); pg.fill("#e-dresscode\\.palette\\.0\\.name", "Sage"); pg.click("[data-add=dresspal]")
        pg.wait_for_function("window.__calls.some(c => c[0]==='save_invitation' && (c[1].p_content.dresscode||{}).palette && c[1].p_content.dresscode.palette.length===2)", timeout=8000)
        pg.wait_for_timeout(1500); d = last(pg).get("dresscode", {})
        chk(f"[{tag}] disimpan lewat save_invitation: enabled, judul, pria, wanita, hindari, keterangan", d.get("enabled") is True and d.get("title") == "Earth tone" and d.get("men") == "Batik" and d.get("women") == "Kebaya" and d.get("avoid") == "Hitam" and d.get("note") == "Sopan", d)
        chk(f"[{tag}] palet: warna baru berisi nama dan warna bawaan #RRGGBB valid", d["palette"][0]["name"] == "Sage" and re.fullmatch(r"#[0-9a-fA-F]{6}", d["palette"][0]["color"]) and re.fullmatch(r"#[0-9a-fA-F]{6}", d["palette"][1]["color"]), d.get("palette"))
        chk(f"[{tag}] kunci lain tetap ikut tersimpan (names, event) dan tidak ada kunci asing", {"names", "event", "dresscode"} <= set(last(pg)) and "sembarang" not in last(pg))
        for _ in range(4): pg.click("[data-add=dresspal]")
        chk(f"[{tag}] batas 6 warna: tombol tambah hilang", pg.locator("#rep-dresspal .rep-it").count() == 6 and pg.locator("[data-add=dresspal]").count() == 0, pg.locator("#rep-dresspal .rep-it").count())
        pg.locator("[data-del=dresspal]").first.click(); pg.wait_for_timeout(300)
        chk(f"[{tag}] hapus warna: tersisa 5 dan tombol tambah kembali", pg.locator("#rep-dresspal .rep-it").count() == 5 and pg.locator("[data-add=dresspal]").count() == 1)
        pg.wait_for_timeout(1600); chk(f"[{tag}] hapus warna tersimpan (5 warna)", len(last(pg)["dresscode"]["palette"]) == 5, last(pg)["dresscode"])
        chk(f"[{tag}] tanpa galat JS", not errs, errs); ctx.close()
    # nilai tersimpan dimuat kembali
    saved = {"enabled": True, "title": "Pastel", "note": "", "men": "", "women": "", "avoid": "", "palette": [{"name": "Rose", "color": "#E8B4B8"}]}
    stub2 = STUB.replace("INV={", "INV={", 1)
    stub2 = stub2.replace("package_type:'essential',slug:'uji-es',status:'draft',event_date:null,content:{}", "package_type:'essential',slug:'uji-es',status:'draft',event_date:null,content:{dresscode:%s}" % json.dumps(saved))
    ctx, pg, errs = page(b, ES, stub=stub2); pg.locator("[data-ac=dresscode]").click()
    chk("nilai tersimpan dimuat kembali: saklar aktif, judul, warna Rose #E8B4B8", pg.is_checked('[data-p="dresscode.enabled"]') and pg.input_value("#e-dresscode\\.title") == "Pastel" and pg.input_value("#e-dresscode\\.palette\\.0\\.name") == "Rose" and pg.input_value("#e-dresscode\\.palette\\.0\\.color").lower() == "#e8b4b8", pg.input_value("#e-dresscode\\.title"))
    chk("memuat ulang tanpa galat JS", not errs, errs); ctx.close()
    # editor mesin 2D universal (Essential dengan capabilities.engine = universal-2d): memakai handler engBind yang sama
    stub3 = STUB.replace("order:function(){return o}", "order:function(){return o},limit:function(){return o}").replace("capabilities:{palettes:[{id:'lavender'", "capabilities:{engine:'universal-2d',palettes:[{id:'lavender'", 1)
    ctx, pg, errs = page(b, ES, stub=stub3)
    if pg.locator("[data-ac=dresscode]").count():
        pg.locator("[data-ac=dresscode]").click(); pg.click("[data-add=dresspal]"); pg.fill("#e-dresscode\\.palette\\.0\\.name", "Sage"); pg.click("[data-add=dresspal]"); pg.wait_for_timeout(1700)
        chk("[Essential 2D universal] palet Dress Code dapat ditambah dan tersimpan (handler mesin 2D)", len(last(pg)["dresscode"]["palette"]) == 2 and last(pg)["dresscode"]["palette"][0]["name"] == "Sage", last(pg).get("dresscode"))
        chk("[Essential 2D universal] tanpa galat JS", not errs, errs)
    else: chk("[Essential 2D universal] bagian Dress Code ada", False, pg.evaluate("[...document.querySelectorAll('.sec .att')].map(e=>e.textContent)"))
    ctx.close()
    # ponsel
    ctx, pg, errs = page(b, ES, 390); pg.locator("[data-ac=dresscode]").click()
    chk("[ponsel] bagian Dress Code terbuka dan tanpa scroll horizontal", pg.locator("#e-dresscode\\.title").is_visible() and pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")); ctx.close()
    b.close()
print(f"\n{ok_n} lulus, {bad_n} gagal"); sys.exit(1 if bad_n else 0)
