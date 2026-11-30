# Uji UI: template Signature/Luxe tanpa daftar scene tidak lagi macet di "Scene 3D" saat checkout (nilai bawaan "tema" tersimpan otomatis
# oleh editor), scene pilihan pengguna tidak ditimpa, dan template ber-scene memakai scene pertama.
import os, sys, re
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "editor-isi.ui.test.py"), encoding="utf-8").read()
head = src.split("ok_n = bad_n = 0")[0]
__file__ = os.path.join(HERE, "x.py")
exec(head)
SG, SG_OLD, SC, SC_PICK = "cccc3333-3333-3333-3333-333333333333", "dddd4444-4444-4444-4444-444444444444", "eeee5555-5555-5555-5555-555555555555", "ffff6666-6666-6666-6666-666666666666"
def inv(i, tpl, pkg, content, slug):
    return "'%s':{id:'%s',title:'Undangan Wedding',category:'wedding',template_id:'%s',package_type:'%s',slug:'%s',status:'draft',event_date:null,content:%s,updated_at:'2020-01-01T00:00:00Z',moderation:null,public_url:null,expires_at:null,theme_key:null}" % (i, i, tpl, pkg, slug, content)
ST = STUB
ST = ST.replace("var TPL={", "var TPL={sg:{slug:'sg',name:'Royal 3D',description:'x',thumbnail_url:'',preview_url:'',package_type:'signature',categories:['wedding'],capabilities:{}},sc:{slug:'sc',name:'Taman 3D',description:'x',thumbnail_url:'',preview_url:'',package_type:'signature',categories:['wedding'],capabilities:{scenes:[{id:'pagi',name:'Pagi'},{id:'malam',name:'Malam'}]}},", 1)
ST = ST.replace("var INV={", "var INV={" + ",".join([inv(SG, "sg", "signature", "{}", "uji-sg"), inv(SG_OLD, "sg", "signature", "{scene:{preset:'',objects:[]},camera:{path:'orbit',speed:5},anim:{intro:'fade',particles:'none',intensity:5},cinematic:{title:'',subtitle:'',letterbox:true,grade:'warm'},texts:{},couple:[],events:[],story:[],accounts:[]}", "uji-sg-old"), inv(SC, "sc", "signature", "{}", "uji-sc"), inv(SC_PICK, "sc", "signature", "{scene:{preset:'malam'}}", "uji-sc-pick")]) + ",", 1)
ST = ST.replace("d=(st.id===INV.luxe.id?INV.luxe:st.id===INV.essential.id?INV.essential:null);", "d=Object.keys(INV).map(function(k){return INV[k]}).filter(function(v){return v.id===st.id})[0]||null;", 1)
ST = ST.replace("order:function(){return o},", "order:function(){return o},limit:function(){return o},", 1)  # editor 3D memakai .limit()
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
def open_editor(b, iid):
    ctx = b.new_context(viewport={"width": 1280, "height": 900}); strip_sri(ctx); errs = []; pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/supabase.js", lambda r: r.fulfill(status=200, content_type="text/javascript", body=ST))
    pg.route("**/fonts.googleapis.com/**", lambda r: r.abort()); pg.route("**/fonts.gstatic.com/**", lambda r: r.abort())
    pg.goto(BASE + "/editor?id=" + iid)
    pg.wait_for_function("window.__calls.some(c => c[0] === 'save_invitation')", timeout=15000)
    return ctx, pg, errs
def last_save(pg): return [c for c in pg.evaluate("window.__calls") if c[0] == "save_invitation"][-1][1]["p_content"]
with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx, pg, errs = open_editor(b, SG); c = last_save(pg)
    chk("Signature tanpa scene (belum pernah disimpan): scene.preset = 'tema' disimpan otomatis", c["scene"]["preset"] == "tema", c.get("scene"))
    chk("Signature tanpa scene: gerakan kamera bawaan tetap terisi", c["camera"]["path"] == "orbit", c.get("camera"))
    chk("Signature: tanpa galat JS", not errs, errs); ctx.close()
    ctx, pg, errs = open_editor(b, SG_OLD); c = last_save(pg)
    chk("Signature yang sudah tersimpan dengan preset kosong diperbaiki menjadi 'tema' dan disimpan ulang", c["scene"]["preset"] == "tema", c.get("scene")); ctx.close()
    ctx, pg, errs = open_editor(b, SC); c = last_save(pg)
    chk("Template ber-scene memakai scene pertamanya ('pagi'), bukan 'tema'", c["scene"]["preset"] == "pagi", c.get("scene")); ctx.close()
    ctx, pg, errs = open_editor(b, SC_PICK); c = last_save(pg)
    chk("Scene pilihan pengguna ('malam') tidak ditimpa", c["scene"]["preset"] == "malam", c.get("scene")); ctx.close()
    b.close()
print(f"\n{ok_n} lulus, {bad_n} gagal"); sys.exit(1 if bad_n else 0)
