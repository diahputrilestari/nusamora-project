import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { PATHNAMES, RESERVED_SEGMENTS, hrefFor, isReservedSegment, resolvePath, type InternalRoute } from "../../src/lib/routing/routes.ts";

const ROOT = new URL("../../", import.meta.url).pathname;

test("halaman Indonesia tanpa awalan (rute final)", () => {
  assert.deepEqual(resolvePath("/"), { kind: "page", locale: "id", route: "/" });
  for (const [p, r] of [["/login", "/login"], ["/register", "/register"], ["/dashboard", "/dashboard"], ["/admin", "/admin"], ["/paket", "/pricing"], ["/template", "/templates"], ["/artikel", "/articles"]] as const) {
    assert.deepEqual(resolvePath(p), { kind: "page", locale: "id", route: r }, p);
  }
  assert.deepEqual(resolvePath("/artikel/cara-membuat-undangan"), { kind: "page", locale: "id", route: "/articles/[slug]" });
});

test("halaman Inggris berawalan /en", () => {
  assert.deepEqual(resolvePath("/en"), { kind: "page", locale: "en", route: "/" });
  for (const [p, r] of [["/en/login", "/login"], ["/en/register", "/register"], ["/en/dashboard", "/dashboard"], ["/en/pricing", "/pricing"], ["/en/templates", "/templates"], ["/en/article", "/articles"]] as const) {
    assert.deepEqual(resolvePath(p), { kind: "page", locale: "en", route: r }, p);
  }
  assert.deepEqual(resolvePath("/en/article/how-to"), { kind: "page", locale: "en", route: "/articles/[slug]" });
});

test("URL undangan lama /<slug> tetap undangan (id), /en/<slug> undangan (en)", () => {
  assert.deepEqual(resolvePath("/dewi-raka"), { kind: "invitation", locale: "id", slug: "dewi-raka" });
  assert.deepEqual(resolvePath("/dewi-raka?to=Budi+Santoso"), { kind: "invitation", locale: "id", slug: "dewi-raka" });
  assert.deepEqual(resolvePath("/en/dewi-raka"), { kind: "invitation", locale: "en", slug: "dewi-raka" });
  assert.deepEqual(resolvePath("/id/dewi-raka"), { kind: "invitation", locale: "id", slug: "dewi-raka" });
});

test("locale tidak valid tidak dianggap locale; slug 2 huruf tidak mungkin (min 3)", () => {
  assert.equal(resolvePath("/fr").kind, "not-found");
  assert.equal(resolvePath("/fr/login").kind, "not-found");
  assert.deepEqual(resolvePath("/fra"), { kind: "invitation", locale: "id", slug: "fra" });
});

test("nama rute tercadang tidak pernah menjadi slug undangan", () => {
  for (const seg of ["masuk", "akun", "konten", "assets", "api", "cari-teman", "admin-keamanan", "account", "checkout", "staff"]) {
    assert.deepEqual(resolvePath(`/${seg}`), { kind: "not-found", locale: "id", reason: "reserved" }, seg);
  }
  assert.ok(isReservedSegment("PAKET"));
});

test("nama bahasa lain tidak menjadi halaman ganda", () => {
  assert.deepEqual(resolvePath("/en/paket"), { kind: "not-found", locale: "en", reason: "reserved" });
  assert.deepEqual(resolvePath("/en/artikel"), { kind: "not-found", locale: "en", reason: "reserved" });
  assert.equal(resolvePath("/article").kind, "not-found");
});

test("slug berformat buruk dan karakter aneh ditolak", () => {
  for (const p of ["/Dewi-Raka", "/a--b", "/-ab", "/ab", "/x%27y", "/a b", `/${"a".repeat(41)}`]) assert.equal(resolvePath(p).kind, "not-found", p);
  assert.equal(resolvePath("/a/b/c").kind, "not-found");
});

test("hrefFor menghasilkan URL publik", () => {
  assert.equal(hrefFor("/", "id"), "/");
  assert.equal(hrefFor("/", "en"), "/en");
  assert.equal(hrefFor("/login", "id"), "/login");
  assert.equal(hrefFor("/articles", "en"), "/en/article");
  assert.equal(hrefFor("/pricing", "id"), "/paket");
  assert.equal(hrefFor("/dashboard", "en"), "/en/dashboard");
});

test("setiap pathname publik tercadang (tidak bisa dipakai slug)", () => {
  for (const [route, p] of Object.entries(PATHNAMES)) {
    const forms = (typeof p === "string" ? [p] : Object.values(p)).filter((f) => !f.includes("["));
    for (const f of forms) { const seg = f.split("/")[1]; if (seg) assert.ok(isReservedSegment(seg), `${route} -> ${f}`); }
    const internal = route.split("/")[1]; if (internal && !internal.startsWith("[")) assert.ok(isReservedSegment(internal), `nama internal ${route}`);
  }
});

test("setiap folder rute statis di src/app/[locale] terdaftar di PATHNAMES", () => {
  const base = join(ROOT, "src/app/[locale]");
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const n of readdirSync(dir)) {
      const p = join(dir, n);
      if (!statSync(p).isDirectory()) continue;
      if (/^\(.*\)$/.test(n)) walk(p);                     // grup rute
      else if (!n.startsWith("[") && !n.startsWith("_")) found.push("/" + n);
    }
  };
  walk(base);
  for (const r of found) assert.ok(r in PATHNAMES, `folder ${r} belum ada di PATHNAMES (lib/routing/routes.ts)`);
});

// Database (slug_available, versi terbaru di backend/reserved-slugs.sql) adalah penjaga akhir slug:
// setiap segmen tercadang (>= 3 karakter) juga harus ditolak di sana.
test("segmen tercadang juga ditolak slug_available di database", () => {
  const sql = readFileSync(join(ROOT, "../backend/reserved-slugs.sql"), "utf8");
  const m = /if s = any \(array\[([^\]]+)\]\)/.exec(sql);
  assert.ok(m, "daftar slug tercadang tidak ditemukan di reserved-slugs.sql");
  const db = new Set([...m![1]!.matchAll(/'([^']+)'/g)].map((x) => x[1]!));
  const gaps = RESERVED_SEGMENTS.filter((s) => s.length >= 3 && !db.has(s));
  assert.deepEqual(gaps, []);
});
