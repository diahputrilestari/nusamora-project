# A5 di browser sungguhan (Chromium):
#  1) 14 template Signature memuat three/gsap/zustand/DRACO dari /assets/vendor (semua host luar diblokir),
#     tanpa galat modul, dan WebGL/canvas terpasang.
#  2) (hanya bila SRI_NETWORK=1, mis. di CI) halaman dengan <script integrity> memuat CDN asli dan integrity cocok
#     (window.supabase / window.THREE terdefinisi, tidak ada galat "integrity").
import http.server, socketserver, threading, os, sys, glob
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def translate_path(self, p): return os.path.join(ROOT, p.split("?")[0].lstrip("/"))
    def guess_type(self, p): return "application/wasm" if p.endswith(".wasm") else ("text/javascript" if p.endswith((".js", ".mjs")) else super().guess_type(p))
srv = socketserver.TCPServer(("127.0.0.1", 0), Q); BASE = "http://127.0.0.1:%d" % srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
ok_n = bad_n = 0
def chk(n, c, d=""):
    global ok_n, bad_n
    if c: ok_n += 1; print("PASS", n)
    else: bad_n += 1; print("FAIL", n, d)
NET = os.environ.get("SRI_NETWORK") == "1"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
    for idx in sorted(glob.glob(os.path.join(ROOT, "assets-signature/invite/*/index.html"))):
        name = idx.split(os.sep)[-2]
        ctx = b.new_context(viewport={"width": 390, "height": 844}); pg = ctx.new_page(); errs, outside, vendor = [], [], []
        pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
        pg.on("console", lambda m: errs.append(m.text[:160]) if m.type == "error" and ("module" in m.text.lower() or "import" in m.text.lower() or "integrity" in m.text.lower()) else None)
        def route(r):
            u = r.request.url
            if u.startswith(BASE):
                if "/assets/vendor/" in u: vendor.append(u)
                return r.continue_()
            outside.append(u); return r.abort()
        pg.route("**/*", route)
        pg.goto(f"{BASE}/assets-signature/invite/{name}/index.html", wait_until="load")
        pg.wait_for_timeout(2500)
        has_canvas = pg.evaluate("!!document.querySelector('canvas')")
        cdn = [u for u in outside if "jsdelivr" in u or "gstatic" in u or "cdnjs" in u]
        chk(f"[{name}] modul three/gsap/zustand dari /assets/vendor", any("three.module.js" in u for u in vendor) and any("gsap" in u for u in vendor), vendor[:3])
        chk(f"[{name}] tidak ada permintaan ke CDN", not cdn, cdn[:3])
        chk(f"[{name}] tanpa galat modul/impor", not errs, errs[:3])
        chk(f"[{name}] kanvas WebGL terpasang", has_canvas)
        ctx.close()
    if NET:
        # Halaman dengan <script integrity>: file CDN asli harus termuat (200) tanpa galat integrity di konsol.
        # Pemeriksaan global hanya untuk halaman yang tidak berpindah sendiri (admin.html mengalihkan tamu ke /masuk).
        for page, glob_name in [("masuk.html", "supabase"), ("admin.html", None), ("konten.html", "supabase"), ("live/index.html", "THREE")]:
            ctx = b.new_context(); pg = ctx.new_page(); errs, loaded = [], []
            pg.on("console", lambda m: errs.append(m.text[:200]) if "integrity" in m.text.lower() else None)
            pg.on("response", lambda r: loaded.append((r.url, r.status)) if ("cdn.jsdelivr.net" in r.url or "cdnjs.cloudflare.com" in r.url) else None)
            pg.goto(f"{BASE}/{page}", wait_until="load"); pg.wait_for_timeout(1500)
            chk(f"[{page}] file CDN ber-integrity termuat (200)", bool(loaded) and all(st == 200 for _, st in loaded), loaded[:3])
            chk(f"[{page}] tanpa galat integrity", not errs, errs[:2])
            if glob_name: chk(f"[{page}] skrip dieksekusi (window.{glob_name})", pg.evaluate(f"typeof window.{glob_name} !== 'undefined'"))
            ctx.close()
        # Kontrol negatif: integrity yang salah HARUS diblokir browser (membuktikan SRI benar-benar aktif, tidak diam-diam mati).
        ctx = b.new_context(); pg = ctx.new_page(); errs = []
        pg.on("console", lambda m: errs.append(m.text[:200]))
        pg.goto(f"{BASE}/robots.txt")
        pg.set_content('<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/dist/umd/supabase.js" integrity="sha384-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" crossorigin="anonymous"></script>')
        pg.wait_for_timeout(2500)
        chk("integrity salah diblokir browser (skrip tidak dieksekusi)", pg.evaluate("typeof window.supabase === 'undefined'") and any("integrity" in e.lower() for e in errs), errs[:2])
        ctx.close()
    else:
        print("INFO bagian CDN+integrity dilewati (SRI_NETWORK != 1); dijalankan di CI security-batch-a")
    b.close()
srv.shutdown()
print("\n%d lulus, %d gagal" % (ok_n, bad_n)); sys.exit(1 if bad_n else 0)
