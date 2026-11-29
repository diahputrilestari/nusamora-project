import { test } from "node:test";
import assert from "node:assert/strict";
import { createLogger, redact } from "../../src/lib/log/logger.ts";

test("kunci rahasia dan nilai mirip token disamarkan, email disembunyikan", () => {
  const r = redact({ password: "rahasia123", access_token: "x", Authorization: "Bearer y", nested: { apikey: "z", note: "hubungi budi@contoh.id" },
    jwt: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sig", key: "sb_secret_abcdef", mid: "SB-Mid-server-abc", count: 3 }) as Record<string, any>;
  assert.equal(r.password, "[disamarkan]"); assert.equal(r.access_token, "[disamarkan]"); assert.equal(r.Authorization, "[disamarkan]");
  assert.equal(r.nested.apikey, "[disamarkan]"); assert.equal(r.nested.note, "hubungi [email]");
  assert.equal(r.jwt, "[disamarkan]"); assert.equal(r.key, "[disamarkan]"); assert.equal(r.mid, "[disamarkan]"); assert.equal(r.count, 3);
});
test("satu baris JSON dengan scope dan event; string panjang dipotong", () => {
  const lines: string[] = [];
  createLogger("uji", (_l, line) => lines.push(line)).warn("sesuatu_terjadi", { detail: "x".repeat(500), code: "ABC" });
  const o = JSON.parse(lines[0]!);
  assert.equal(o.scope, "uji"); assert.equal(o.event, "sesuatu_terjadi"); assert.equal(o.level, "warn");
  assert.equal(o.detail.length, 200); assert.equal(o.code, "[disamarkan]");
});
test("Error dicatat sebagai nama + pesan (tanpa stack)", () => {
  const r = redact(new TypeError("gagal untuk a@b.co")) as Record<string, string>;
  assert.deepEqual(r, { name: "TypeError", message: "gagal untuk [email]" });
});
