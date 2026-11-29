import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNextPath } from "../../src/lib/auth/redirect.ts";

test("path relatif situs sendiri diterima", () => {
  assert.equal(safeNextPath("/akun"), "/akun");
  assert.equal(safeNextPath("/en/dashboard?tab=1"), "/en/dashboard?tab=1");
  assert.equal(safeNextPath("%2Fakun"), "/akun");
});

test("open redirect ditolak", () => {
  for (const v of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "%2F%2Fevil.com", "/%2F/evil.com", "\\\\evil.com",
    "/api/health", "/akun\nSet-Cookie:x", "evil.com", "", "   ", "/%E0%A4%A", "/" + "a".repeat(600)]) {
    const r = safeNextPath(v, "/");
    assert.ok(r === "/" || (r.startsWith("/") && !r.startsWith("//")), `${JSON.stringify(v)} -> ${r}`);
    assert.ok(!/evil/.test(r), `${JSON.stringify(v)} -> ${r}`);
  }
  assert.equal(safeNextPath(null, "/x"), "/x");
  assert.equal(safeNextPath(["/akun"], "/x"), "/x");
});
