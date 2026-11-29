import { test } from "node:test";
import assert from "node:assert/strict";
import { mapAuthError, validateLogin, validateNewPassword, validateRegister } from "../../src/lib/auth/validate.ts";

const base = { name: " Dewi  Ayu ", email: " Dewi@Contoh.ID ", password: "sandi-panjang-1", whatsapp: "0812-3456 789", plan: "", terms: true };
test("registrasi: normalisasi dan aturan", () => {
  const r = validateRegister(base);
  assert.ok(r.ok); if (r.ok) { assert.equal(r.value.name, "Dewi Ayu"); assert.equal(r.value.email, "dewi@contoh.id"); assert.equal(r.value.whatsapp, "08123456789"); }
  assert.deepEqual(validateRegister({ ...base, password: "pendek123" }), { ok: false, error: "password" });
  assert.deepEqual(validateRegister({ ...base, password: " ".repeat(12) }), { ok: false, error: "password" });
  assert.deepEqual(validateRegister({ ...base, whatsapp: "abc" }), { ok: false, error: "whatsapp" });
  assert.deepEqual(validateRegister({ ...base, terms: false }), { ok: false, error: "terms" });
  assert.deepEqual(validateRegister({ ...base, email: "bukan-email" }), { ok: false, error: "input" });
});
test("login dan sandi baru", () => {
  assert.equal(validateLogin("a@b.co", "x"), null);
  assert.equal(validateLogin("a@b", "x"), "input");
  assert.equal(validateLogin("a@b.co", ""), "input");
  assert.equal(validateNewPassword("sandi-panjang-1", "sandi-panjang-1"), null);
  assert.equal(validateNewPassword("sandi-panjang-1", "lain"), "mismatch");
  assert.equal(validateNewPassword("x".repeat(129)), "password");
});
test("peta galat Auth generik", () => {
  assert.equal(mapAuthError({ status: 400, code: "invalid_credentials", message: "Invalid login credentials" }), "invalid");
  assert.equal(mapAuthError({ status: 400, code: "email_not_confirmed" }), "invalid");
  assert.equal(mapAuthError({ status: 429 }), "rate_limited");
  assert.equal(mapAuthError({ status: 400, code: "over_email_send_rate_limit" }), "rate_limited");
  assert.equal(mapAuthError({ status: 400, message: "captcha protection: request disallowed (no captcha_token found)" }), "captcha");
  assert.equal(mapAuthError({ status: 422, code: "weak_password" }), "weak_password");
  assert.equal(mapAuthError({ status: 503 }), "unavailable");
  assert.equal(mapAuthError(null), null);
});
