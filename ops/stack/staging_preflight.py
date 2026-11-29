#!/usr/bin/env python3
"""Pemeriksaan awal koneksi Supabase STAGING sebelum SQL apa pun dijalankan (dipakai .github/workflows/staging.yml).

Memastikan STAGING_DB_URL, STAGING_SUPABASE_URL, STAGING_PROJECT_REF, dan kunci API menunjuk ke proyek yang SAMA,
formatnya cocok dengan Supabase Session Pooler (atau koneksi langsung db.<ref>.supabase.co), dan tidak menunjuk ke
proyek production. Lalu mencoba terhubung (hanya `select`) dan menerjemahkan galat koneksi menjadi tindakan.

Keamanan log: tidak pernah mencetak password, connection string, username lengkap, atau kunci. Password dan username
didaftarkan ke ::add-mask:: sebelum apa pun dicetak (GitHub hanya menyamarkan nilai secret UTUH, bukan potongannya).
Tidak mengubah password, tidak menulis ke database.

Lingkungan: DB_URL, SUPABASE_URL, PROJECT_REF, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, PRODUCTION_REF (opsional).
"""
from __future__ import annotations

import base64
import json
import os
import re
import subprocess
import sys
import urllib.parse as up

REF_RE = re.compile(r"^[a-z0-9]{20}$")
POOLER_RE = re.compile(r"^aws-\d+-[a-z]{2}-[a-z]+-\d+\.pooler\.supabase\.com$")
DIRECT_RE = re.compile(r"^db\.([a-z0-9]{20})\.supabase\.co$")


class Fail(Exception):
    pass


def jwt_claims(token: str) -> dict | None:
    parts = token.split(".")
    if len(parts) != 3:
        return None
    try:
        pad = parts[1] + "=" * (-len(parts[1]) % 4)
        return json.loads(base64.urlsafe_b64decode(pad))
    except Exception:
        return None


def check_config(env: dict) -> tuple[dict, list[str]]:
    """Validasi tanpa jaringan. Mengembalikan (info aman untuk dicetak, daftar nilai yang harus disamarkan)."""
    ref = env.get("PROJECT_REF", "").strip()
    db_url = env.get("DB_URL", "")
    sb_url = env.get("SUPABASE_URL", "").strip().rstrip("/")
    prod = env.get("PRODUCTION_REF", "").strip()
    masks: list[str] = []

    if not REF_RE.fullmatch(ref):
        raise Fail("STAGING_PROJECT_REF bukan ref proyek Supabase (20 karakter huruf kecil/angka, dari Project Settings > General > Project ID).")
    if prod and prod == ref:
        raise Fail("STAGING_PROJECT_REF sama dengan ref PRODUCTION. Workflow staging dihentikan.")
    m = re.fullmatch(r"https://([a-z0-9]{20})\.supabase\.co", sb_url)
    if not m or m.group(1) != ref:
        raise Fail("STAGING_SUPABASE_URL harus https://<STAGING_PROJECT_REF>.supabase.co dengan ref yang sama.")

    try:
        u = up.urlsplit(db_url)
        host, port = (u.hostname or ""), u.port
    except ValueError:
        raise Fail("STAGING_DB_URL tidak bisa diurai (port bukan angka, atau ada karakter khusus pada password yang belum di-URL-encode).")
    user = up.unquote(u.username or "")
    pw = up.unquote(u.password or "")
    masks += [x for x in (pw, user, u.password or "", u.username or "") if x]
    if u.scheme not in ("postgresql", "postgres"):
        raise Fail("STAGING_DB_URL harus diawali postgresql:// (URI), bukan format key=value atau JDBC.")
    if not pw:
        raise Fail("STAGING_DB_URL tidak memuat password (ganti [YOUR-PASSWORD] dengan password database staging).")
    if any(ch in (u.password or "") for ch in "@/?#[] "):
        raise Fail("Password memuat karakter khusus yang belum di-URL-encode (mis. @ -> %40, / -> %2F, # -> %23).")
    db = u.path.lstrip("/")
    if db != "postgres":
        raise Fail(f"Nama database harus 'postgres' (diterima: '{db or '(kosong)'}').")
    if prod and (prod in db_url or prod in sb_url):
        raise Fail("STAGING_DB_URL/STAGING_SUPABASE_URL memuat ref PRODUCTION. Workflow staging dihentikan.")

    if POOLER_RE.fullmatch(host):
        mode = "session-pooler"
        if user == "postgres":
            raise Fail("Shared pooler butuh username postgres.<STAGING_PROJECT_REF>, bukan 'postgres' saja.")
        if not user.startswith("postgres."):
            raise Fail("Username shared pooler harus berbentuk postgres.<STAGING_PROJECT_REF>.")
        if user != f"postgres.{ref}":
            raise Fail("Ref pada username STAGING_DB_URL (postgres.<ref>) TIDAK sama dengan STAGING_PROJECT_REF: secret menunjuk proyek lain.")
        if port != 5432:
            raise Fail(f"Port {port}: pakai Session pooler (5432). Transaction pooler (6543) tidak menyimpan state sesi (set role, tabel sementara) yang dipakai uji.")
    elif DIRECT_RE.fullmatch(host):
        mode = "direct"
        if DIRECT_RE.fullmatch(host).group(1) != ref:
            raise Fail("Host db.<ref>.supabase.co pada STAGING_DB_URL tidak sama dengan STAGING_PROJECT_REF.")
        if user != "postgres":
            raise Fail("Koneksi langsung (db.<ref>.supabase.co) memakai username 'postgres'.")
        if port != 5432:
            raise Fail("Koneksi langsung memakai port 5432.")
    elif host.endswith(".pooler.supabase.com"):
        raise Fail(f"Host pooler '{host}' tidak berbentuk aws-<N>-<region>.pooler.supabase.com.")
    else:
        raise Fail("Host STAGING_DB_URL bukan host Supabase (aws-<N>-<region>.pooler.supabase.com atau db.<ref>.supabase.co).")

    keys = {}
    for name, want_role in (("SUPABASE_ANON_KEY", "anon"), ("SUPABASE_SERVICE_ROLE_KEY", "service_role")):
        tok = env.get(name, "")
        c = jwt_claims(tok)
        if c is None:
            keys[name] = "format baru (sb_publishable/sb_secret), ref tidak tertanam: dilewati" if tok.startswith(("sb_publishable_", "sb_secret_")) else "bukan JWT: dilewati"
            continue
        if c.get("ref") and c["ref"] != ref:
            raise Fail(f"{name.replace('SUPABASE_', 'STAGING_')} milik proyek lain (klaim ref tidak sama dengan STAGING_PROJECT_REF).")
        if prod and c.get("ref") == prod:
            raise Fail(f"{name} adalah kunci PRODUCTION.")
        if c.get("role") and c["role"] != want_role:
            raise Fail(f"{name.replace('SUPABASE_', 'STAGING_')} ber-role '{c['role']}', seharusnya '{want_role}'.")
        keys[name] = "ref cocok" if c.get("ref") else "tanpa klaim ref"

    info = {"mode": mode, "host": host if mode == "session-pooler" else "db.<STAGING_PROJECT_REF>.supabase.co", "port": port,
            "database": db, "username": "postgres.<STAGING_PROJECT_REF> (cocok)" if mode == "session-pooler" else "postgres",
            "supabase_url": "cocok dengan STAGING_PROJECT_REF", "production_ref_guard": "aktif" if prod else "tidak diset (vars.SUPABASE_PRODUCTION_REF)",
            "keys": keys}
    return info, masks


def explain(stderr: str) -> str:
    s = stderr.lower()
    if "tenant/user" in s or "tenant or user not found" in s:
        return ("Pooler tidak mengenali proyek ini. Biasanya: (1) host pooler salah cluster: aws-0 vs aws-1 dst., host tidak bisa "
                "ditebak dari region; salin dari Connect > Session pooler; (2) proyek staging sedang PAUSED (proyek gratis dijeda "
                "setelah tidak aktif) atau baru di-resume/di-restore; (3) ref di username salah. Ini konfigurasi, bukan password.")
    if "password authentication failed" in s:
        return "Username/host benar tetapi password salah: perbarui STAGING_DB_URL dengan password database staging yang berlaku (jangan reset otomatis)."
    if "could not translate host name" in s or "name or service not known" in s:
        return "Hostname tidak ditemukan DNS: periksa salinan host."
    if "network is unreachable" in s or "timeout" in s or "timed out" in s:
        return "Tidak bisa dijangkau. Host db.<ref>.supabase.co hanya IPv6 di paket gratis; runner GitHub butuh Session pooler (IPv4)."
    if "max client connections" in s or "too many" in s:
        return "Batas koneksi pooler tercapai; coba lagi nanti."
    return "Galat koneksi lain (lihat pesan tersamarkan di atas)."


def redact(text: str, secrets: list[str]) -> str:
    for x in sorted({x for x in secrets if x and len(x) >= 3}, key=len, reverse=True):
        text = text.replace(x, "***")
    return text


def main() -> int:
    env = dict(os.environ)
    try:
        info, masks = check_config(env)
    except Fail as e:
        print(f"::error::Preflight staging: {e}")
        return 1
    for x in dict.fromkeys(masks):
        print(f"::add-mask::{x}")
    print("Preflight staging (tanpa kredensial):")
    for k, v in info.items():
        print(f"  {k}: {v}")
    secrets = masks + [env.get("DB_URL", ""), env.get("PROJECT_REF", ""), env.get("SUPABASE_ANON_KEY", ""), env.get("SUPABASE_SERVICE_ROLE_KEY", "")]
    r = subprocess.run(["psql", env["DB_URL"], "-X", "-Atc", "select current_database() || '|' || current_user || '|' || current_setting('server_version')"],
                       capture_output=True, text=True, env={**env, "PGCONNECT_TIMEOUT": "15"}, timeout=60)
    if r.returncode != 0:
        print("psql (tersamarkan): " + redact(r.stderr.strip(), secrets)[:600])
        print(f"::error::Preflight staging: koneksi gagal. {explain(r.stderr)}")
        return 1
    dbname, cur_user, ver = (r.stdout.strip().split("|") + ["", "", ""])[:3]
    if dbname != "postgres" or cur_user != "postgres":
        print(f"::error::Preflight staging: terhubung sebagai {cur_user!r} ke {dbname!r}, seharusnya postgres/postgres.")
        return 1
    print(f"  koneksi: OK (database postgres, peran postgres, server {ver})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
