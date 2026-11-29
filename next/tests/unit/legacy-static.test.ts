import { test } from "node:test";
import assert from "node:assert/strict";
import { THEMES_3D, legacyCsp, legacyStatic } from "../../src/lib/routing/legacy-static.ts";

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

test("panel admin vanilla lewat route handler terperiksa; URL lama vanilla dialihkan", () => {
  assert.deepEqual(legacyStatic("/admin"), { type: "rewrite", to: "/legacy-admin" });
  assert.deepEqual(legacyStatic("/en/admin"), { type: "rewrite", to: "/legacy-admin" });
  assert.deepEqual(legacyStatic("/admin-keamanan"), { type: "rewrite", to: "/legacy-admin/keamanan" });
  assert.deepEqual(legacyStatic("/masuk"), { type: "redirect", to: "/login" });
  assert.deepEqual(legacyStatic("/akun"), { type: "redirect", to: "/dashboard" });
  assert.equal(legacyStatic("/admin/x"), null);
  assert.deepEqual(legacyStatic("/editor-3d"), { type: "rewrite", to: "/legacy-editor" });
});
