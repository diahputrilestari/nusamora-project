import { test } from "node:test";
import assert from "node:assert/strict";
import { checkSlugLocal, isCategory, isPackage, normalizeSlugInput, slugSuggestions } from "../../src/lib/invitations/slug.ts";

test("normalisasi ketikan slug", () => {
  assert.equal(normalizeSlugInput("Raka  Sinta"), "raka-sinta");
  assert.equal(normalizeSlugInput("x".repeat(60)).length, 40);
});
test("aturan lokal = aturan DB; nama rute tercadang ditolak", () => {
  assert.equal(checkSlugLocal("").state, "idle");
  const code = (s: string) => { const r = checkSlugLocal(s); return r.state === "bad" ? r.code : r.state; };
  assert.equal(code("raka-sinta"), "ok");
  assert.equal(code("ab"), "len");
  assert.equal(code("Raka"), "chars");
  assert.equal(code("raka_sinta"), "chars");
  assert.equal(code("-raka"), "edge");
  assert.equal(code("raka--sinta"), "edge");
  for (const r of ["admin", "dashboard", "buat", "create", "login", "paket", "artikel", "masuk"]) assert.equal(code(r), "reserved", r);
});
test("saran slug valid dan tidak melebihi 40 karakter", () => {
  assert.deepEqual(slugSuggestions("raka", 2026), ["raka-2026", "raka-undangan", "undangan-raka"]);
  assert.ok(slugSuggestions("x".repeat(36), 2026).every((s) => s.length <= 40));
});
test("kategori dan paket whitelist", () => {
  assert.ok(isCategory("wedding")); assert.ok(!isCategory("WEDDING")); assert.ok(!isCategory(null));
  assert.ok(isPackage("luxe")); assert.ok(!isPackage("gratis"));
});
