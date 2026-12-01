// Uji unit menu Dress Code venue Luxe (live/live-content.js): isi pelanggan menggantikan menu bawaan tema; teks di-escape; warna divalidasi.
import fs from "node:fs"; import vm from "node:vm"; import assert from "node:assert/strict";
const code = fs.readFileSync(new URL("../../live/live-content.js", import.meta.url), "utf8");
let pass = 0; const ok = (n) => { pass++; console.log("LULUS ", n); };
function boot(data) {
  const opened = []; const el = () => ({ style: {}, appendChild() {}, setAttribute() {}, classList: { add() {}, remove() {}, toggle() {} }, querySelector() { return null; }, querySelectorAll() { return []; } });
  const ctx = { console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, INVDATA: {}, nmToastMsg: "", openM: (t, h, o) => opened.push({ t, h, o }), nav: () => {},
    document: { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: el, head: { appendChild() {} }, body: { appendChild() {} } } };
  ctx.window = ctx; ctx.dresscode = () => opened.push({ t: "BAWAAN" });
  vm.createContext(ctx); vm.runInContext(code, ctx);
  ctx.NMLC.apply(data, { token: "a".repeat(32), rpc: () => Promise.resolve(null) });
  return { ctx, opened };
}
{ const { ctx, opened } = boot({ names: { a: "A" }, category: "wedding" }); ctx.dresscode();
  assert.equal(opened[0].t, "BAWAAN"); ok("tanpa dresscode dari server: menu Dress Code bawaan tema tetap dipakai"); }
{ const { ctx, opened } = boot({ names: { a: "A" }, category: "wedding", dresscode: null }); ctx.dresscode();
  assert.equal(opened[0].t, "BAWAAN"); ok("dresscode null (dimatikan pelanggan): menu bawaan tetap"); }
{ const d = { enabled: true, title: "Earth tone", note: "Sopan\nrapi", men: "Batik", women: "Kebaya", avoid: "Hitam", palette: [{ name: "Sage", color: "#9CAF88" }, { name: "Bad", color: "red;background:url(//x)" }, { name: "X", color: "#12345" }] };
  const { ctx, opened } = boot({ names: { a: "A" }, category: "wedding", dresscode: d }); ctx.dresscode();
  const o = opened[0]; assert.equal(o.t, "Dress Code"); assert.equal(o.o.eyebrow, "Tata Busana"); ok("dresscode pelanggan menggantikan menu bawaan (judul Dress Code)");
  for (const k of ["Earth tone", "Sopan<br>rapi", "Batik", "Kebaya", "Hitam", "Tamu Laki-laki", "Tamu Perempuan", "Mohon Dihindari", "Sage", "background:#9CAF88"]) assert.ok(o.h.includes(k), k);
  ok("isi tampil: judul, keterangan (baris baru), pria, wanita, hindari, palet");
  assert.ok(!o.h.includes("url(") && !o.h.includes("#12345") && !o.h.includes("red;"), o.h); ok("warna tidak valid dibuang (tanpa injeksi style)"); }
{ const d = { enabled: true, title: "<img src=x onerror=alert(1)>", men: "<script>alert(2)</script>", palette: [] };
  const { ctx, opened } = boot({ names: { a: "A" }, category: "wedding", dresscode: d }); ctx.dresscode(); const h = opened[0].h;
  assert.ok(!h.includes("<img") && !h.includes("<script") && h.includes("&lt;img") && h.includes("&lt;script"), h); ok("HTML di isian di-escape"); }
{ const d = { enabled: true, title: "T", men: "x".repeat(900), palette: Array.from({ length: 12 }, (_, i) => ({ name: "n" + i, color: "#11223" + (i % 10) })) };
  const { ctx, opened } = boot({ names: { a: "A" }, category: "wedding", dresscode: d }); ctx.dresscode(); const h = opened[0].h;
  assert.ok(!h.includes("x".repeat(201)) && (h.match(/<i style=/g) || []).length <= 6); ok("panjang teks dibatasi 200 dan palet maksimal 6"); }
console.log(`SEMUA LULUS: ${pass}`);
