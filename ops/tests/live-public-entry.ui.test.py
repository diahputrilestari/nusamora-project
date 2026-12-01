# Uji UI tautan umum undangan Luxe (assets/invite/core/boot.js + backend/live-public-entry.sql), Postgres LOKAL sungguhan.
# Permintaan halaman ke Supabase dicegat Playwright lalu dijalankan sebagai anon di Postgres lokal; host luar lain diblokir.
# Jalankan: DB_URL=postgres://... python3 ops/tests/live-public-entry.ui.test.py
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
U = uuid.uuid4().hex[:8]; UID = str(uuid.uuid4()); LUXE = "uji-luxe-" + U; ESS = "uji-ess-" + U
psql("""insert into auth.users (id, email) values (:'u', 'lp-ui@uji.local');
insert into public.invitations (user_id, title, status, slug, plan_id, package_type, experience, expires_at, content) values
 (:'u', 'Luxe', 'aktif', :'l', 'luxe', 'luxe', 'live', now() + interval '1 day', '{"names":{"a":"Rina","b":"Dimas"}}'),
 (:'u', 'Essential', 'aktif', :'e', 'essential', 'essential', '2d', now() + interval '1 day', '{"names":{"a":"Ani","b":"Budi"}}');""", u=UID, l=LUXE, e=ESS)
calls = []; fail_entry = {"on": False}
def route(r):
    url = r.request.url
    if url.startswith(BASE): return r.continue_()
    if not url.startswith(SB): return r.abort()
    path = url[len(SB):].split("?")[0]; h = {"access-control-allow-origin": BASE}
    if r.request.method == "OPTIONS": return r.fulfill(status=204, headers={**h, "access-control-allow-headers": "*", "access-control-allow-methods": "POST"})
    fn = path.rsplit("/", 1)[-1]; a = json.loads(r.request.post_data or "{}"); calls.append(fn)
    if fn == "get_public_invitation":
        out = psql("set role anon; select public.get_public_invitation(p_slug => (j->>'p_slug'))::text from (select :'j'::jsonb j) x;", j=json.dumps(a)).splitlines()[-1]
        return r.fulfill(status=200, content_type="application/json", body=out, headers=h)
    if fn == "live_public_entry":
        if fail_entry["on"]: return r.fulfill(status=404, content_type="application/json", body='{"message":"function not found"}', headers=h)
        try: out = psql("set role anon; select to_json(public.live_public_entry(p_slug => (j->>'p_slug'), p_name => (j->>'p_name')))::text from (select :'j'::jsonb j) x;", j=json.dumps(a)).splitlines()[-1]
        except subprocess.CalledProcessError: return r.fulfill(status=400, content_type="application/json", body='{"message":"ruangan_penuh"}', headers=h)   # seperti PostgREST: galat SQL -> 400
        return r.fulfill(status=200, content_type="application/json", body=out, headers=h)
    return r.fulfill(status=404, content_type="application/json", body="[]", headers=h)
def open_page(b, query, ctx=None):
    ctx = ctx or b.new_context(viewport={"width": 420, "height": 900}); errs = []
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); pg.route("**/*", route)
    pg.goto(BASE + "/assets/invite/frame.html" + query); return ctx, pg, errs
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        calls.clear(); ctx, pg, errs = open_page(b, "?slug=" + LUXE)
        pg.wait_for_selector("form input[name=n]", timeout=15000)
        chk("tamu umum ditanya namanya sebelum masuk venue", "live_public_entry" not in calls)
        pg.fill("form input[name=n]", "  Budi   Santoso "); pg.click("form button[type=submit]")
        pg.wait_for_url(re.compile(r"/live/\?t=[0-9a-f]{32}$"), timeout=15000); tk = pg.url.split("t=")[1]
        chk("Luxe tanpa ?t=: tautan umum masuk venue /live/?t=<token 32 hex>", True)
        chk("nama yang diketik tamu tersimpan (spasi dirapikan), bukan 'Tamu'", psql("select name from public.invitation_guests where token = :'t'", t=tk) == "Budi Santoso")
        chk("token tamu umum disimpan di perangkat (localStorage nm:lt2:<slug>)", pg.evaluate("localStorage.getItem('nm:lt2:%s')" % LUXE) == tk)
        chk("tamu umum tercatat di database dan tidak tampil sebagai tamu pemilik", psql("select count(*) from public.invitation_guests where token = :'t' and public_entry", t=tk) == "1")
        n1 = calls.count("live_public_entry")
        pg.goto(BASE + "/assets/invite/frame.html?slug=" + LUXE); pg.wait_for_url(re.compile(r"/live/\?t=[0-9a-f]{32}$"), timeout=15000)
        chk("kunjungan ulang memakai token yang sama dan tidak membuat tamu baru", pg.url.split("t=")[1] == tk and calls.count("live_public_entry") == n1 == 1, (pg.url, calls))
        chk("tanpa galat JS di halaman undangan (galat THREE di /live/ diabaikan: CDN diblokir harness)", not [e for e in errs if "THREE" not in e], errs); ctx.close()
        # tautan pribadi tamu (?t=) tidak berubah
        calls.clear(); tkn = psql("insert into public.invitation_guests (invitation_id, name) select id, 'Siti' from public.invitations where slug = :'l' returning token", l=LUXE).splitlines()[0]
        ctx, pg, errs = open_page(b, "?slug=%s&t=%s" % (LUXE, tkn)); pg.wait_for_url(re.compile(r"/live/\?t=" + tkn + "$"), timeout=15000)
        chk("tautan pribadi ?t= tetap ke venue dan tidak memanggil live_public_entry", "live_public_entry" not in calls, calls); ctx.close()
        # essential tetap 2D
        calls.clear(); ctx, pg, errs = open_page(b, "?slug=" + ESS); pg.wait_for_selector("#app *", timeout=15000); pg.wait_for_timeout(1500)
        chk("Essential: tetap 2D, tidak ke venue dan tidak membuat tamu umum", "/live/" not in pg.url and "live_public_entry" not in calls, (pg.url, calls)); ctx.close()
        # gagal -> cadangan 2D
        fail_entry["on"] = True; calls.clear(); ctx, pg, errs = open_page(b, "?slug=" + LUXE); pg.wait_for_selector("form input[name=n]", timeout=15000); pg.fill("form input[name=n]", "Uji"); pg.click("form button[type=submit]"); pg.wait_for_selector("#app *", timeout=15000); pg.wait_for_timeout(1500)
        chk("live_public_entry gagal (mis. migrasi belum dijalankan): Luxe tetap tampil 2D, tanpa galat", "/live/" not in pg.url and not errs and "live_public_entry" in calls, (pg.url, errs, calls)); ctx.close()
        fail_entry["on"] = False
        # undangan penuh (500 tamu umum) -> cadangan 2D
        psql("insert into public.invitation_guests (invitation_id, name, public_entry) select id, 'Tamu', true from public.invitations, generate_series(1, 500) where slug = :'l'", l=LUXE)
        ctx, pg, errs = open_page(b, "?slug=" + LUXE); pg.wait_for_selector("form input[name=n]", timeout=15000); pg.fill("form input[name=n]", "Uji"); pg.click("form button[type=submit]"); pg.wait_for_selector("#app *", timeout=15000); pg.wait_for_timeout(1500)
        chk("ruangan penuh (500 tamu umum, perangkat baru): tetap 2D, tanpa galat JS", "/live/" not in pg.url and not errs, (pg.url, errs)); ctx.close()
        b.close()
finally:
    psql("delete from public.invitations where slug in (:'l', :'e'); delete from auth.users where id = :'u'", l=LUXE, e=ESS, u=UID)
print(f"\n{ok_n} lulus, {bad_n} gagal"); sys.exit(1 if bad_n else 0)
