import { test } from "node:test";
import assert from "node:assert/strict";
import { hasSessionCookie, THEMES_3D, legacyCsp, legacyStatic as ls, vanillaRoute } from "../../src/lib/routing/legacy-static.ts";

const legacyStatic = (p: string) => ls(p, "next");

test("rute aplikasi dan undangan tidak disentuh", () => {
  for (const p of ["/", "/paket", "/uji-undangan", "/en/dashboard", "/assetsx", "/livex", "/preview"]) assert.equal(legacyStatic(p), null, p);
});

test("build 3D: folder wajib bergaris miring, index tanpa ekstensi, tema tak dikenal 404", () => {
  assert.equal(THEMES_3D.size, 14);
  assert.deepEqual(legacyStatic("/assets-signature/invite/keraton-jawa"), { type: "redirect", to: "/assets-signature/invite/keraton-jawa/" });
  assert.deepEqual(legacyStatic("/assets-signature/invite/keraton-jawa/"), { type: "rewrite", to: "/assets-signature/invite/keraton-jawa/index.html" });
  assert.deepEqual(legacyStatic("/assets-signature/invite/index"), { type: "rewrite", to: "/assets-signature/invite/index.html" });
  assert.deepEqual(legacyStatic("/assets-signature/invite/tema-palsu/"), { type: "notfound" });
  assert.deepEqual(legacyStatic("/assets-signature/invite/keraton-jawa/js"), { type: "notfound" });
});

test("venue live dan sisa path aset tanpa ekstensi", () => {
  assert.deepEqual(legacyStatic("/live"), { type: "redirect", to: "/live/" });
  assert.deepEqual(legacyStatic("/live/"), { type: "rewrite", to: "/live/index.html" });
  assert.deepEqual(legacyStatic("/live/jawa-tengah"), { type: "rewrite", to: "/live/jawa-tengah.html" });
  assert.deepEqual(legacyStatic("/live/lain"), { type: "notfound" });
  assert.deepEqual(legacyStatic("/assets/invite"), { type: "notfound" });
});

test("CSP halaman vanilla: tanpa eval, tanpa analytics, frame-ancestors self", () => {
  const c = legacyCsp();
  assert.doesNotMatch(c, /unsafe-eval|googletagmanager|google-analytics/);
  assert.match(c, /frame-ancestors 'self'/);
  assert.match(c, /object-src 'none'/);
});

test("panel admin vanilla di /staff lewat route handler terperiksa; /admin lama bukan lagi panel", () => {
  assert.deepEqual(legacyStatic("/staff"), { type: "rewrite", to: "/legacy-admin" });
  assert.deepEqual(legacyStatic("/staff/keamanan"), { type: "rewrite", to: "/legacy-admin/keamanan" });
  for (const old of ["/admin", "/en/admin", "/admin-keamanan", "/staff/x", "/en/staff"]) assert.equal(legacyStatic(old), null, old);
  assert.equal(hasSessionCookie(["sb-ixzmogwaaajkyltcnwaf-auth-token"]), true);
  assert.equal(hasSessionCookie(["sb-abc-auth-token.0", "x"]), true);
  assert.equal(hasSessionCookie(["NEXT_LOCALE", "sb-abc-auth-token-code-verifier"]), false);
  assert.deepEqual(legacyStatic("/masuk"), { type: "redirect", to: "/login" });
  assert.deepEqual(legacyStatic("/akun"), { type: "redirect", to: "/dashboard" });
  assert.equal(legacyStatic("/admin/x"), null);
  assert.deepEqual(legacyStatic("/editor-3d"), { type: "rewrite", to: "/legacy-editor" });
});

test("mode vanilla (production): halaman situs lama disajikan apa adanya, setara .htaccess", () => {
  const v = (p: string) => ls(p, "vanilla");
  assert.deepEqual(v("/"), { type: "rewrite", to: "/vp/page/index" });
  for (const n of ["masuk", "daftar", "akun", "buat", "editor", "pembayaran", "paket", "template", "preview", "lupa-password", "atur-password", "syarat-ketentuan", "kebijakan-privasi", "cari-teman", "portofolio"])
    assert.deepEqual(v(`/${n}`), { type: "rewrite", to: `/vp/page/${n}` }, n);
  assert.deepEqual(v("/artikel"), { type: "rewrite", to: "/vp/artikel" });
  assert.deepEqual(v("/artikel/tips-a-b"), { type: "rewrite", to: "/vp/artikel/tips-a-b" });
  assert.deepEqual(v("/template/pernikahan"), { type: "rewrite", to: "/vp/kategori/pernikahan" });
  assert.deepEqual(v("/template/lamaran"), { type: "redirect", to: "/template/pernikahan" });
  assert.deepEqual(v("/bantuan"), { type: "rewrite", to: "/vp/page/konten" });
  assert.deepEqual(v("/info/cara-bayar"), { type: "rewrite", to: "/vp/page/konten" });
  assert.deepEqual(v("/portofolio/x-y"), { type: "rewrite", to: "/vp/page/portofolio" });
  assert.deepEqual(v("/konten"), { type: "redirect", to: "/artikel" });
  assert.deepEqual(v("/paket.html"), { type: "redirect", to: "/paket" });
  assert.deepEqual(v("/index.html"), { type: "redirect", to: "/" });
  // URL rebuild Next -> halaman vanilla setara
  assert.deepEqual(v("/login"), { type: "redirect", to: "/masuk" });
  assert.deepEqual(v("/dashboard"), { type: "redirect", to: "/akun" });
  assert.deepEqual(v("/dashboard/tamu"), { type: "redirect", to: "/akun" });
  assert.deepEqual(v("/editor-3d"), { type: "redirect", to: "/editor" });
  assert.deepEqual(v("/en"), { type: "redirect", to: "/" });
  assert.deepEqual(v("/en/pricing"), { type: "redirect", to: "/pricing" });
  // tetap: admin terlindung (/staff), /admin lama = alamat biasa (404 standar), undangan, aset
  assert.deepEqual(v("/staff"), { type: "rewrite", to: "/legacy-admin" });
  // demo Essential & pratinjau pemilik memakai mesin undangan vanilla
  assert.deepEqual(v("/undangan"), { type: "rewrite", to: "/vp/page/undangan" });
  assert.equal(v("/admin"), null);
  assert.deepEqual(v("/en/admin"), { type: "redirect", to: "/admin" });
  assert.equal(v("/uji-undangan"), null);
  assert.equal(vanillaRoute("/api/health"), null);
  assert.deepEqual(v("/live"), { type: "redirect", to: "/live/" });
});
