# Uji UI ujung-ke-ujung RSVP + kode edit (Security Batch A, A1/A2) di undangan 2D (undangan.html).
# Tidak ada mock logika: permintaan halaman ke Supabase dicegat Playwright lalu diteruskan ke
#   - Postgres LOKAL (get_public_invitation / list_wishes sebagai anon), dan
#   - handler Edge guest-submit SUNGGUHAN (ops/tests/guest-submit-bridge.mjs) -> RPC SQL sungguhan.
# Semua host luar lain diblokir. Jalankan: DB_URL=postgres://... python3 ops/tests/invite-rsvp-code.ui.test.py
import http.server, socketserver, threading, os, json, subprocess, sys, uuid, re
from playwright.sync_api import sync_playwright
DB = os.environ.get("DB_URL", "")
if not DB or re.search(r"supabase\.(co|com)", DB): print("DB_URL lokal wajib"); sys.exit(2)
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SB = "https://ixzmogwaaajkyltcnwaf.supabase.co"   # dari assets/config.js; semua permintaan ke host ini dicegat, tidak pernah keluar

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

SLUG = "uji-ui-" + uuid.uuid4().hex[:8]; UID = str(uuid.uuid4()); INV = str(uuid.uuid4())
psql("""insert into auth.users (id, email) values (:'u', 'ui@uji.local');
insert into public.invitations (id, user_id, title, status, slug, plan_id, package_type, expires_at, content)
values (:'i', :'u', 'UI', 'aktif', :'s', 'essential', 'essential', now() + interval '1 day', '{"names":{"a":"Rina","b":"Dimas"},"features":{"rsvp":true,"guestbook":true}}');""", u=UID, i=INV, s=SLUG)
seen_urls = []

def route(r):
    url = r.request.url; seen_urls.append(url)
    if url.startswith(BASE): return r.continue_()
    if not url.startswith(SB): return r.abort()
    path = url[len(SB):].split("?")[0]
    if r.request.method == "OPTIONS": return r.fulfill(status=204, headers={"access-control-allow-origin": BASE, "access-control-allow-headers": "*", "access-control-allow-methods": "POST"})
    body = r.request.post_data or "{}"
    if path in ("/rest/v1/rpc/get_public_invitation", "/rest/v1/rpc/list_wishes"):
        fn = path.rsplit("/", 1)[1]; a = json.loads(body)
        sql = "set role anon; select public.get_public_invitation(p_slug => (j->>'p_slug'))::text from (select :'j'::jsonb j) x;" if fn == "get_public_invitation" \
            else "set role anon; select public.list_wishes(p_slug => (j->>'p_slug'), p_before => (j->>'p_before')::timestamptz, p_limit => (j->>'p_limit')::int)::text from (select :'j'::jsonb j) x;"
        out = psql(sql, j=json.dumps(a)).splitlines()[-1]
        return r.fulfill(status=200, content_type="application/json", body=out, headers={"access-control-allow-origin": BASE})
    if path == "/functions/v1/guest-submit":
        p = subprocess.run(["node", "--experimental-strip-types", os.path.join(ROOT, "ops/tests/guest-submit-bridge.mjs")], input=json.dumps({"origin": BASE, "ip": "203.0.113.20", "body": body}),
                           capture_output=True, text=True, env={**os.environ, "DB_URL": DB})
        if p.returncode: print(p.stderr[-400:]); return r.fulfill(status=500, body="{}")
        res = json.loads(p.stdout)
        return r.fulfill(status=res["status"], content_type="application/json", body=res["body"], headers={"access-control-allow-origin": BASE})
    return r.fulfill(status=404, content_type="application/json", body="[]", headers={"access-control-allow-origin": BASE})

def page(b):
    ctx = b.new_context(viewport={"width": 420, "height": 900}); errs = []
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); pg.route("**/*", route)
    pg.goto(BASE + "/undangan.html?slug=" + SLUG); pg.wait_for_selector("#rsvp-f", state="attached", timeout=20000)
    if pg.query_selector("#open-btn"): pg.click("#open-btn"); pg.wait_for_selector("#cover", state="detached", timeout=10000) if pg.query_selector("#cover") else None
    return ctx, pg, errs
def submit(pg, name, att="hadir"):
    pg.evaluate("""([n, a]) => { const f = document.querySelector('#rsvp-f'); f.name.value = n; f.querySelector('input[name=attendance][value="' + a + '"]').checked = true;
                     f.dispatchEvent(new Event('change')); f.querySelector('button[type=submit]').click(); }""", [name, att])

try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        # --- perangkat 1: RSVP pertama
        c1, pg, errs = page(b)
        submit(pg, "Budi Santoso")
        pg.wait_for_selector("#rsvp-code", state="attached", timeout=15000)
        code = pg.text_content("#rsvp-code").strip()
        chk("RSVP pertama menampilkan kode edit", re.fullmatch(r"[2-9A-HJ-NP-Z]{4}(-[2-9A-HJ-NP-Z]{4}){4}", code) is not None, code)
        saved = json.loads(pg.evaluate("localStorage.getItem('nm:rsvp:%s')" % SLUG))
        chk("kode disimpan di perangkat ini (localStorage)", saved.get("code") == code)
        chk("kode tidak pernah muncul di URL mana pun", all(code not in u and code.replace("-", "") not in u for u in seen_urls + [pg.url]))
        chk("DB menyimpan hash, bukan kode", psql("select count(*) from public.rsvps where invitation_id = :'i' and edit_token_hash is not null and position(:'c' in edit_token_hash) = 0", i=INV, c=code.replace("-", "")) == "1")
        chk("tanpa galat JavaScript (perangkat 1)", not errs, errs)
        c1.close()

        # --- perangkat 2: nama sama tanpa kode -> ditolak, form kode terbuka
        c2, pg, errs = page(b)
        submit(pg, "budi santoso", "tidak")
        pg.wait_for_function("document.querySelector('#rsvp-e').textContent.length > 0", timeout=15000)
        chk("nama sama tanpa kode ditolak dengan pesan jelas", "kode edit" in pg.text_content("#rsvp-e"))
        chk("kolom kode edit otomatis terbuka", pg.is_visible("#rsvp-kw"))
        chk("RSVP asli tidak berubah", psql("select attendance from public.rsvps where invitation_id = :'i'", i=INV) == "hadir")
        pg.fill("#rsvp-kc", "AAAA-BBBB-CCCC-DDDD-EEEE"); pg.click("#rsvp-kb")
        pg.wait_for_function("/tidak cocok/.test(document.querySelector('#rsvp-e').textContent)", timeout=15000)
        chk("kode salah -> pesan 'tidak cocok'", True)
        pg.fill("#rsvp-kc", code.lower().replace("-", " ")); pg.click("#rsvp-kb")
        pg.wait_for_selector("#rsvp-re", timeout=15000)
        chk("kode benar (format bebas) membuka jawaban di perangkat lain", "Budi Santoso" in pg.text_content("#rsvp-box"))
        pg.click("#rsvp-re"); pg.wait_for_selector("#rsvp-f")
        submit(pg, "Budi Santoso", "tidak"); pg.wait_for_selector("#rsvp-re", timeout=15000)
        chk("edit dari perangkat lain tersimpan di DB", psql("select attendance || '/' || pax || '/' || count(*) over () from public.rsvps where invitation_id = :'i'", i=INV) == "tidak/0/1")
        chk("tanpa galat JavaScript (perangkat 2)", not errs, errs)
        c2.close(); b.close()
finally:
    psql("delete from public.invitations where id = :'i'; delete from auth.users where id = :'u'; delete from public.rate_limits where key like 'guest:%';", i=INV, u=UID)
    srv.shutdown()
print("\n%d lulus, %d gagal" % (ok_n, bad_n)); sys.exit(1 if bad_n else 0)
