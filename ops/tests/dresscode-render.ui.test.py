# Uji UI Dress Code di undangan 2D (assets/invite/core/{data,engine}.js), Postgres LOKAL sungguhan (backend/invitation-dresscode.sql).
# Jalankan: DB_URL=postgres://... python3 ops/tests/dresscode-render.ui.test.py
import http.server, socketserver, threading, os, json, subprocess, sys, uuid, re
from playwright.sync_api import sync_playwright
DB = os.environ.get("DB_URL", "")
if not DB or re.search(r"supabase\.(co|com)", DB): print("DB_URL lokal wajib"); sys.exit(2)
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SB = "https://ixzmogwaaajkyltcnwaf.supabase.co"
def psql(sql, **v):
    args = ["psql", DB, "-v", "ON_ERROR_STOP=1", "-At", "-q"] + sum([["-v", f"{k}={x}"] for k, x in v.items()], [])
    return subprocess.run(args, input=sql, capture_output=True, text=True, check=True).stdout.strip()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def translate_path(self, p): return os.path.join(ROOT, p.split("?")[0].lstrip("/"))
srv = socketserver.TCPServer(("127.0.0.1", 0), Q); BASE = "http://127.0.0.1:%d" % srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
ok_n = bad_n = 0
def chk(n, c, d=""):
    global ok_n, bad_n
    if c: ok_n += 1; print("PASS", n)
    else: bad_n += 1; print("FAIL", n, d)
U = uuid.uuid4().hex[:8]; UID = str(uuid.uuid4())
S = {k: f"uji-dc-{k}-{U}" for k in ("on", "off", "none", "evil")}
BASEC = {"names": {"a": "Rina", "b": "Dimas"}, "event": {"venue": "Gedung Asri", "start": "10:00"}}
DRESS = {"enabled": True, "title": "Earth tone & pastel", "note": "Mohon hadir tepat waktu.\nBusana sopan.", "men": "Batik lengan panjang", "women": "Kebaya warna lembut", "avoid": "Putih dan hitam pekat",
         "palette": [{"name": "Sage", "color": "#9CAF88"}, {"name": "Blush", "color": "#E8B4B8"}]}
EVIL = {"enabled": True, "title": "<img src=x onerror=window.__xss=1>", "men": "<script>window.__xss=2</script>", "palette": [{"name": "Bad", "color": "red;background:url(//evil)"}, {"name": "Ok", "color": "#112233"}, {"name": "x", "color": "#12345"}]}
def mk(slug, content): return (slug, json.dumps({**BASEC, **content}))
rows = [mk(S["on"], {"dresscode": DRESS}), mk(S["off"], {"dresscode": {**DRESS, "enabled": False}}), mk(S["none"], {}), mk(S["evil"], {"dresscode": EVIL})]
psql("insert into auth.users (id, email) values (:'u', 'dc-ui@uji.local');", u=UID)
for slug, c in rows:
    psql("insert into public.invitations (user_id, title, status, slug, plan_id, package_type, experience, event_date, expires_at, content) values (:'u', 'Uji', 'aktif', :'s', 'essential', 'essential', '2d', current_date + 30, now() + interval '1 day', :'c'::jsonb)", u=UID, s=slug, c=c)
def route(r):
    url = r.request.url
    if url.startswith(BASE): return r.continue_()
    if not url.startswith(SB): return r.abort()
    h = {"access-control-allow-origin": BASE}
    if r.request.method == "OPTIONS": return r.fulfill(status=204, headers={**h, "access-control-allow-headers": "*", "access-control-allow-methods": "POST"})
    fn = url[len(SB):].split("?")[0].rsplit("/", 1)[-1]; a = json.loads(r.request.post_data or "{}")
    if fn == "get_public_invitation":
        out = psql("set role anon; select public.get_public_invitation(p_slug => (j->>'p_slug'))::text from (select :'j'::jsonb j) x;", j=json.dumps(a)).splitlines()[-1]
        return r.fulfill(status=200, content_type="application/json", body=out, headers=h)
    return r.fulfill(status=200, content_type="application/json", body="[]", headers=h)
def load(b, slug, vw=420):
    ctx = b.new_context(viewport={"width": vw, "height": 900}); errs = []; pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); pg.route("**/*", route)
    pg.goto(BASE + "/assets/invite/frame.html?slug=" + slug); pg.wait_for_selector("section[data-nav]", state="attached", timeout=20000); return ctx, pg, errs
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for vw, tag in ((420, "ponsel"), (1280, "desktop")):
            ctx, pg, errs = load(b, S["on"], vw)
            chk(f"[{tag}] Dress Code aktif: bagian #dresscode tampil", pg.locator("#dresscode").count() == 1)
            t = pg.inner_text("#dresscode")
            chk(f"[{tag}] judul, keterangan (baris baru dipertahankan), pria, wanita, hindari tampil", all(k in t for k in ["Earth tone & pastel", "Mohon hadir tepat waktu.", "Busana sopan.", "Batik lengan panjang", "Kebaya warna lembut", "Putih dan hitam pekat", "Tamu laki-laki", "Tamu perempuan", "Mohon dihindari"]), t)
            chk(f"[{tag}] palet: 2 warna dengan nama dan warna latar", pg.locator("#dresscode .dr-pal li").count() == 2 and "rgb(156, 175, 136)" in pg.eval_on_selector("#dresscode .dr-pal i", "e => getComputedStyle(e).backgroundColor") and "Sage" in t and "Blush" in t)
            order = pg.evaluate("[...document.querySelectorAll('section[data-nav]')].map(s => s.id)")
            chk(f"[{tag}] disisipkan tepat setelah Acara", "acara" in order and order.index("dresscode") == order.index("acara") + 1, order)
            chk(f"[{tag}] menu dock memuat 'Dress Code'", "Dress Code" in pg.inner_text("body"))
            chk(f"[{tag}] tanpa scroll horizontal", pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
            chk(f"[{tag}] tanpa galat JS", not errs, errs); ctx.close()
        ctx, pg, errs = load(b, S["off"]); chk("enabled=false: tidak ada bagian Dress Code", pg.locator("#dresscode").count() == 0); ctx.close()
        ctx, pg, errs = load(b, S["none"]); chk("tanpa dresscode: tidak ada bagian Dress Code dan undangan tetap tampil", pg.locator("#dresscode").count() == 0 and pg.locator("#acara").count() == 1); ctx.close()
        ctx, pg, errs = load(b, S["evil"]); pg.wait_for_timeout(800)
        chk("HTML/skrip di isian ditampilkan sebagai teks, tidak dijalankan", pg.evaluate("window.__xss") is None and "<img src=x" in pg.inner_text("#dresscode") and pg.locator("#dresscode img, #dresscode script").count() == 0, pg.inner_text("#dresscode"))
        chk("warna tidak valid dibuang (hanya #RRGGBB yang lolos), tidak ada injeksi style", pg.locator("#dresscode .dr-pal li").count() == 1 and "evil" not in pg.inner_html("#dresscode"), pg.inner_html("#dresscode")[:400]); ctx.close()
        b.close()
finally:
    psql("delete from public.invitations where slug like :'p'; delete from auth.users where id = :'u'", p="uji-dc-%-" + U, u=UID)
print(f"\n{ok_n} lulus, {bad_n} gagal"); sys.exit(1 if bad_n else 0)
