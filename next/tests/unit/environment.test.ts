import { test } from "node:test";
import assert from "node:assert/strict";
import { appEnv, checkSupabaseSeparation, supabaseRef } from "../../src/lib/config/environment.ts";

const PROD = "abcdefghijklmnopqrst";
test("APP_ENV default development", () => { assert.equal(appEnv(undefined), "development"); assert.equal(appEnv("staging"), "staging"); assert.equal(appEnv("prod"), "development"); });
test("ref project dari URL", () => { assert.equal(supabaseRef(`https://${PROD}.supabase.co`), PROD); assert.equal(supabaseRef("http://127.0.0.1:54321"), null); });
test("staging yang menunjuk project production ditolak", () => {
  assert.deepEqual(checkSupabaseSeparation({ env: "staging", url: `https://${PROD}.supabase.co`, productionRef: PROD }), { ok: false, reason: "staging_uses_production" });
  assert.deepEqual(checkSupabaseSeparation({ env: "development", url: `https://${PROD}.supabase.co`, productionRef: PROD }), { ok: false, reason: "staging_uses_production" });
});
test("staging wajib mengisi SUPABASE_PRODUCTION_REF", () => {
  assert.deepEqual(checkSupabaseSeparation({ env: "staging", url: "https://zzzzzzzzzzzzzzzzzzzz.supabase.co", productionRef: "" }), { ok: false, reason: "production_ref_missing" });
});
test("staging ke project staging dan production ke production diterima", () => {
  assert.deepEqual(checkSupabaseSeparation({ env: "staging", url: "https://zzzzzzzzzzzzzzzzzzzz.supabase.co", productionRef: PROD }), { ok: true });
  assert.deepEqual(checkSupabaseSeparation({ env: "production", url: `https://${PROD}.supabase.co`, productionRef: PROD }), { ok: true });
  assert.deepEqual(checkSupabaseSeparation({ env: "development", url: "http://127.0.0.1:54399", productionRef: undefined }), { ok: true });
});
