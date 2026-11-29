import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// Penjaga statis untuk kode Next.js: aturan arsitektur keamanan yang tidak boleh dilanggar diam-diam.
const SRC = new URL("../../src/", import.meta.url).pathname;
const files: string[] = [];
const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) && files.push(p); } };
walk(SRC);
// komentar dibuang agar penjelasan seperti "tanpa service_role" tidak dihitung sebagai pemakaian
const read = (p: string) => readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");

test("tidak ada service role key / kunci rahasia di aplikasi Next.js", () => {
  for (const f of files) assert.ok(!/service_role|SERVICE_ROLE|MIDTRANS_SERVER_KEY|RATE_LIMIT_SALT/.test(read(f)), relative(SRC, f));
});
test("dangerouslySetInnerHTML hanya di komponen JSON-LD yang meng-escape <", () => {
  for (const f of files) if (relative(SRC, f) !== "components/seo/JsonLd.tsx") assert.ok(!/dangerouslySetInnerHTML/.test(read(f)), relative(SRC, f));
  assert.match(readFileSync(join(SRC, "components/seo/JsonLd.tsx"), "utf8"), /replace\(\/<\/g, "\\\\u003c"\)/);
});
test("identitas server dari auth.getUser(), bukan getSession()", () => {
  for (const f of files) assert.ok(!/auth\.getSession\(/.test(read(f)), relative(SRC, f));
});
test("variabel NEXT_PUBLIC_ tidak bernama rahasia", () => {
  for (const f of files) for (const m of read(f).matchAll(/NEXT_PUBLIC_[A-Z0-9_]+/g)) assert.ok(!/SECRET|SERVICE|PRIVATE|SALT|SERVER_KEY/.test(m[0]), `${relative(SRC, f)}: ${m[0]}`);
});
test("klien Supabase hanya dibuat lewat lib/supabase atau fitur undangan publik", () => {
  const allowed = ["lib/supabase/client.ts", "lib/supabase/server.ts", "lib/supabase/middleware.ts", "lib/supabase/anon.ts", "features/invitations/public.ts"];
  for (const f of files) if (/create(Server|Browser)?Client\(\s*[a-z]/i.test(read(f)) && /@supabase\//.test(read(f))) assert.ok(allowed.includes(relative(SRC, f)), relative(SRC, f));
});

test("setiap page di grup terlindungi memanggil penjaga sendiri (layout bukan batas keamanan)", () => {
  for (const f of files) {
    const r = relative(SRC, f);
    if (/^app\/\[locale\]\/\((dashboard|admin)\)\/.*page\.tsx$/.test(r)) assert.ok(/require(User|Admin)\(/.test(read(f)), r);
  }
});
