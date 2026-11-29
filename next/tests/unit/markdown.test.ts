import { test } from "node:test";
import assert from "node:assert/strict";
import { parseInline, parseMarkdown, plainText, safeHref } from "../../src/lib/content/markdown.ts";

test("blok: heading, kutipan, daftar, paragraf", () => {
  const b = parseMarkdown("# Judul\n\n> kutip\n> dua\n\n- satu\n- dua\n\nbaris 1\nbaris 2");
  assert.deepEqual(b.map((x) => x.t), ["h", "quote", "ul", "p"]);
  assert.equal((b[0] as { level: number }).level, 2);
  const lv = parseMarkdown("## A\n\n### B\n\n#### C").map((x) => (x as { level: number }).level);
  assert.deepEqual(lv, [2, 3, 4]);
});
test("inline: tebal, miring, tautan, gambar", () => {
  const i = parseInline("Halo **dunia** dan *kamu* lihat [situs](https://nusamora.com/x) ![g](/assets/a.webp)");
  assert.deepEqual(i.map((x) => x.t), ["text", "strong", "text", "em", "text", "link", "text", "img"]);
});
test("URL berbahaya dibuang, teks dipertahankan sebagai teks", () => {
  const i = parseInline("[klik](javascript:alert(1)) ![x](data:image/png;base64,AA) [a](//evil.com)");
  assert.ok(i.every((x) => x.t === "text"));
  for (const u of ["javascript:alert(1)", "data:text/html,x", "//evil.com", "https://u:p@x.com", "vbscript:x"]) assert.equal(safeHref(u), "", u);
  assert.equal(safeHref("http://x.com/a"), "https://x.com/a");
});
test("HTML mentah tetap teks (tidak dirender sebagai HTML)", () => {
  const b = parseMarkdown("<script>alert(1)</script>");
  assert.deepEqual(b, [{ t: "p", lines: [[{ t: "text", v: "<script>alert(1)</script>" }]] }]);
});
test("plainText untuk meta description", () => { assert.equal(plainText("# Judul **tebal** [x](https://a.b)"), "Judul tebal x"); });
