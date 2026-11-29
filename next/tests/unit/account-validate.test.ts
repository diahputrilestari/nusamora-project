import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell, guestLink, normWa, validateGuest, validateProfile, waLink } from "../../src/lib/account/validate.ts";

test("normalisasi WhatsApp", () => {
  assert.equal(normWa("0812-3456 7890"), "+6281234567890");
  assert.equal(normWa("6281234567890"), "+6281234567890");
  assert.equal(normWa("+44 20 7946 0958"), "+442079460958");
  assert.equal(normWa(""), "");
});

test("validasi profil", () => {
  assert.deepEqual(validateProfile("  Dewi   Lestari ", "0812345678"), { ok: true, value: { fullName: "Dewi Lestari", whatsapp: "+62812345678" } });
  assert.deepEqual(validateProfile("D", ""), { ok: false, error: "name" });
  assert.deepEqual(validateProfile("<b>x</b>", ""), { ok: false, error: "name" });
  assert.deepEqual(validateProfile("Dewi", "12ab"), { ok: false, error: "whatsapp" });
  assert.deepEqual(validateProfile("Dewi", ""), { ok: true, value: { fullName: "Dewi", whatsapp: null } });
});

test("validasi tamu", () => {
  assert.deepEqual(validateGuest("Budi", ""), { ok: true, value: { name: "Budi", phone: null } });
  assert.deepEqual(validateGuest("", ""), { ok: false, error: "name" });
  assert.deepEqual(validateGuest("Budi", "abc"), { ok: false, error: "phone" });
  assert.equal(validateGuest("x".repeat(101), "").ok, false);
});

test("CSV aman dari formula injection", () => {
  assert.equal(csvCell("=HYPERLINK(1)"), `"'=HYPERLINK(1)"`);
  assert.equal(csvCell('a"b'), `"a""b"`);
  assert.equal(csvCell(null), `""`);
});

test("tautan tamu dan WhatsApp", () => {
  const t = "a".repeat(32);
  assert.equal(guestLink("https://nusamora.com/", "dewi-raka", "essential", "Budi & Ani", t), `https://nusamora.com/dewi-raka?to=Budi%20%26%20Ani&t=${t}`);
  assert.equal(guestLink("https://nusamora.com", "x", "luxe", "Budi", t), `https://nusamora.com/live/?t=${t}`);
  assert.equal(guestLink("https://nusamora.com", "x", "essential", "Budi", "bukan-token"), "");
  assert.equal(waLink("0812345678", "Halo"), "https://wa.me/62812345678?text=Halo");
  assert.equal(waLink(null, "Halo"), "");
});
