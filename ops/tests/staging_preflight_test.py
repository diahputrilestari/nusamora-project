"""Uji ops/stack/staging_preflight.py tanpa jaringan: python3 -I ops/tests/staging_preflight_test.py"""
import importlib.util, pathlib, sys

p = pathlib.Path(__file__).resolve().parents[1] / "stack" / "staging_preflight.py"
spec = importlib.util.spec_from_file_location("pf", p); pf = importlib.util.module_from_spec(spec); spec.loader.exec_module(pf)

REF, OTHER, PROD = "abcdefghij0123456789", "zzzzzzzzzz0123456789", "pppppppppp0123456789"
def jwt(ref, role):
    import base64, json
    b = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")
    return f"{b({'alg':'HS256'})}.{b({'ref':ref,'role':role})}.sig"
BASE = {"PROJECT_REF": REF, "SUPABASE_URL": f"https://{REF}.supabase.co", "PRODUCTION_REF": PROD,
        "DB_URL": f"postgresql://postgres.{REF}:rahasia%40123@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres",
        "SUPABASE_ANON_KEY": jwt(REF, "anon"), "SUPABASE_SERVICE_ROLE_KEY": jwt(REF, "service_role")}
fails = 0
def case(name, over, expect):
    global fails
    env = {**BASE, **over}
    try:
        info, masks = pf.check_config(env); got = "ok"
        import urllib.parse as up
        pw = up.unquote(up.urlsplit(env["DB_URL"]).password or "")
        assert pw in masks and all(pw not in str(v) for v in info.values()), "password tidak disamarkan / bocor ke info"
    except pf.Fail as e:
        got = str(e)
        assert "rahasia" not in got, "password bocor ke pesan galat"
    ok = (got == "ok") if expect == "ok" else (expect in got)
    print(("LULUS " if ok else "GAGAL ") + name + ("" if ok else f" -> {got}")); fails += (not ok)

case("session pooler benar", {}, "ok")
case("direct benar", {"DB_URL": f"postgresql://postgres:x@db.{REF}.supabase.co:5432/postgres"}, "ok")
case("kunci format baru dilewati", {"SUPABASE_ANON_KEY": "sb_publishable_x", "SUPABASE_SERVICE_ROLE_KEY": "sb_secret_y"}, "ok")
case("username tanpa ref di pooler", {"DB_URL": "postgresql://postgres:x@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"}, "postgres.<STAGING_PROJECT_REF>, bukan")
case("ref username beda", {"DB_URL": f"postgresql://postgres.{OTHER}:x@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"}, "TIDAK sama")
case("transaction pooler 6543", {"DB_URL": BASE["DB_URL"].replace(":5432", ":6543")}, "Session pooler (5432)")
case("database bukan postgres", {"DB_URL": BASE["DB_URL"].replace("/postgres", "/lain")}, "harus 'postgres'")
case("tanpa password", {"DB_URL": f"postgresql://postgres.{REF}@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres"}, "tidak memuat password")
case("password @ belum di-encode", {"DB_URL": f"postgresql://postgres.{REF}:a@b@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres"}, "URL-encode")
case("bukan URI", {"DB_URL": "host=x user=y"}, "postgresql://")
case("host bukan supabase", {"DB_URL": f"postgresql://postgres.{REF}:x@evil.example.com:5432/postgres"}, "bukan host Supabase")
case("direct ref beda", {"DB_URL": f"postgresql://postgres:x@db.{OTHER}.supabase.co:5432/postgres"}, "tidak sama dengan STAGING_PROJECT_REF")
case("URL API beda ref", {"SUPABASE_URL": f"https://{OTHER}.supabase.co"}, "STAGING_SUPABASE_URL")
case("ref tidak valid", {"PROJECT_REF": "Proyek"}, "20 karakter")
case("ref = production", {"PROJECT_REF": PROD, "SUPABASE_URL": f"https://{PROD}.supabase.co"}, "PRODUCTION")
case("anon key proyek lain", {"SUPABASE_ANON_KEY": jwt(OTHER, "anon")}, "milik proyek lain")
case("service key tertukar dengan anon", {"SUPABASE_SERVICE_ROLE_KEY": jwt(REF, "anon")}, "seharusnya 'service_role'")
case("tanpa PRODUCTION_REF tetap jalan", {"PRODUCTION_REF": ""}, "ok")
assert "pooler salah cluster" in pf.explain("FATAL:  (ENOTFOUND) tenant/user postgres.x not found")
assert "password salah" in pf.explain("FATAL: password authentication failed for user")
assert pf.redact("u postgres.abc:pw1@h", ["pw1", "postgres.abc"]) == "u ***:***@h"
print("LULUS explain/redact")
sys.exit(1 if fails else 0)
