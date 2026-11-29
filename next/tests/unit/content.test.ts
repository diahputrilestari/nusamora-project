import { test } from "node:test";
import assert from "node:assert/strict";
import { capsFrom, checks, contentForSave, deepMerge, fullContent, storagePathOf, titleOf, toOpts, uploadPath } from "../../src/lib/invitations/content.ts";

const caps = capsFrom({ palettes: [{ id: "sage", name: "Sage" }, "gold"], fonts: ["classic"], scenes: ["x"] });
test("opsi kemampuan template", () => {
  assert.deepEqual(caps.palettes, [{ id: "sage", name: "Sage" }, { id: "gold", name: "gold" }]);
  assert.deepEqual(toOpts([null, 3, { name: "tanpa id" }]), []);
});
test("isi lengkap: bawaan + paket + tersimpan; isi tersimpan menang, array diganti", () => {
  const c = fullContent("essential", caps, { names: { a: "Dewi" }, photos: { gallery: ["u1"] }, design2d: { font: "classic" } });
  assert.equal(c.names.a, "Dewi"); assert.equal(c.names.b, "");
  assert.deepEqual(c.photos.gallery, ["u1"]);
  assert.deepEqual(c.design2d, { palette: "sage", font: "classic", accent: "" });
  assert.equal(c.event.tz, "WIB");
});
test("deepMerge tidak mengubah objek asal", () => {
  const a = { x: { y: 1 } }; const b = deepMerge(a, { x: { z: 2 } });
  assert.deepEqual(a, { x: { y: 1 } }); assert.deepEqual(b, { x: { y: 1, z: 2 } });
});
test("hanya kunci paket yang dikirim; kunci Signature tetap dipertahankan untuk paket Signature", () => {
  const ess = contentForSave("essential", fullContent("essential", caps, { scene: { preset: "x" }, liar: 1 }));
  assert.ok(!("scene" in ess) && !("liar" in ess) && "design2d" in ess);
  const sig = contentForSave("signature", fullContent("signature", caps, { scene: { preset: "bali" }, camera: { speed: 3 } }));
  assert.deepEqual(sig.scene, { preset: "bali" }); assert.ok(!("design2d" in sig));
});
test("judul dan kelengkapan", () => {
  assert.equal(titleOf("wedding", { a: "Dewi", b: "Raka" }, "Undangan"), "Dewi & Raka");
  assert.equal(titleOf("birthday", { a: " Sinta ", b: "x" }, "Undangan"), "Sinta");
  assert.equal(titleOf("seminar", { a: "", b: "" }, "Undangan Seminar"), "Undangan Seminar");
  const ck = checks("essential", "wedding", fullContent("essential", caps, { names: { a: "Dewi" } }), "");
  assert.deepEqual(ck.filter((x) => x.ok).map((x) => x.key), ["name", "design"]);
  assert.ok(!checks("signature", "birthday", fullContent("signature", caps, {}), "2027-01-01").some((x) => x.key === "partner" || x.key === "design"));
});
test("path Storage hanya milik pengguna", () => {
  const u = "https://p.supabase.co/storage/v1/object/public/invitation-media/uid-1/inv/1-a.webp";
  assert.equal(storagePathOf(u, "uid-1"), "uid-1/inv/1-a.webp");
  assert.equal(storagePathOf(u, "uid-2"), null);
  assert.equal(storagePathOf("https://p.supabase.co/storage/v1/object/public/invitation-media/uid-1/../uid-2/x.webp", "uid-1"), null);
  assert.equal(uploadPath("uid-1", "inv", 5, "Ab/../9"), "uid-1/inv/5-b9.webp");
});
import { isPaymentUrl } from "../../src/lib/payments/redirect.ts";
test("redirect pembayaran hanya ke Midtrans https", () => {
  assert.ok(isPaymentUrl("https://app.sandbox.midtrans.com/snap/v4/redirection/abc"));
  assert.ok(isPaymentUrl("https://app.midtrans.com/snap/v4/redirection/abc"));
  for (const u of ["http://app.midtrans.com/x", "https://app.midtrans.com.evil.io/x", "https://evil.io/?app.midtrans.com", "https://u:p@app.midtrans.com/", "javascript:alert(1)", 5])
    assert.equal(isPaymentUrl(u), false, String(u));
});
