import { test } from "node:test";
import assert from "node:assert/strict";
import { httpsUrl, mediaUrl } from "../../src/lib/security/url.ts";

const SB = "https://abcd.supabase.co";
test("mediaUrl: hanya storage proyek atau path situs sendiri (A3)", () => {
  assert.ok(mediaUrl(`${SB}/storage/v1/object/public/invitation-media/u/a.webp`, SB));
  assert.equal(mediaUrl("/assets/img/a.webp", SB), "/assets/img/a.webp");
  for (const v of ["https://evil.com/storage/v1/object/public/x.webp", "http://abcd.supabase.co/storage/v1/object/public/x", `${SB}:8443/storage/v1/object/x`,
    "https://u:p@abcd.supabase.co/storage/v1/object/x", `${SB}/rest/v1/rpc/x`, "//evil.com/a.webp", "/a/../b", "javascript:alert(1)", "data:image/png;base64,AA", 42, null]) {
    assert.equal(mediaUrl(v, SB), "", String(v));
  }
  assert.equal(mediaUrl(`${SB}/storage/v1/object/public/x.webp`, undefined), "");
});
test("httpsUrl: https saja, tanpa kredensial", () => {
  assert.ok(httpsUrl("https://maps.google.com/?q=solo"));
  for (const v of ["http://x.com", "javascript:alert(1)", "https://u:p@x.com", "data:text/html,x", ""]) assert.equal(httpsUrl(v), "", v);
});
