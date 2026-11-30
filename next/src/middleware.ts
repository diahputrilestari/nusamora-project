import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { updateSession } from "./lib/supabase/middleware";
import { buildCsp, cspHeaderName, makeNonce } from "./lib/security/csp";
import { OK_PATH } from "./lib/routing/routes";
import { hasSessionCookie, legacyCsp, legacyStatic } from "./lib/routing/legacy-static";

const intl = createMiddleware(routing);

/**
 * Menambahkan header PERMINTAAN (dibaca Server Components dan Next untuk nonce CSP) pada respons middleware apa pun
 * (next / rewrite / redirect), dengan mekanisme yang sama seperti NextResponse.next({ request: { headers } }).
 * Objek NextRequest asli TIDAK dibuat ulang: membuat NextRequest baru mengubah origin nextUrl (mis. 127.0.0.1 ->
 * localhost) sehingga rewrite locale "as-needed" dianggap rewrite eksternal dan memantul menjadi redirect.
 */
function setRequestHeaders(response: NextResponse, request: NextRequest, extra: Record<string, string>) {
  const names = new Set((response.headers.get("x-middleware-override-headers") ?? "").split(",").filter(Boolean));
  const already = new Set(names);
  request.headers.forEach((v, k) => {
    if (!already.has(k)) { response.headers.set(`x-middleware-request-${k}`, v); names.add(k); }
  });
  for (const [k, v] of Object.entries(extra)) { response.headers.set(`x-middleware-request-${k.toLowerCase()}`, v); names.add(k.toLowerCase()); }
  response.headers.set("x-middleware-override-headers", [...names].join(","));
}

/**
 * next-intl membentuk URL rewrite/redirect dari request.url, yang di server standalone berhost "localhost" walau
 * permintaan datang lewat host lain (127.0.0.1, domain di balik proxy Hostinger). Rewrite dengan host berbeda
 * diperlakukan Next sebagai rewrite EKSTERNAL (memantul jadi 307), dan redirect akan mengarah ke localhost.
 * Keduanya diselaraskan ke host permintaan (rewrite) atau dijadikan relatif (redirect).
 */
function alignHost(response: NextResponse, request: NextRequest) {
  const host = request.nextUrl.host;
  const rw = response.headers.get("x-middleware-rewrite");
  if (rw) {
    try {
      const u = new URL(rw);
      if (u.host !== host) { u.protocol = request.nextUrl.protocol; u.host = host; response.headers.set("x-middleware-rewrite", u.toString()); }
    } catch { /* biarkan */ }
  }
  const loc = response.headers.get("location");
  if (loc) {
    try {
      const u = new URL(loc, request.nextUrl);
      if (u.host !== host) response.headers.set("location", u.pathname + u.search + u.hash);
    } catch { /* biarkan */ }
  }
}

/**
 * Redirect ke path di host permintaan (middleware Next menolak Location relatif). Pemetaan rute memakai 307 (sementara)
 * agar tidak tersimpan permanen di cache browser saat pemetaan berubah (30 Nov: 308 /masuk -> /login versi lama
 * tersimpan di browser lalu bertabrakan dengan /login -> /masuk). Garis miring akhir tetap 308.
 */
function relRedirect(request: NextRequest, to: string, status: 307 | 308 = 307) {
  return NextResponse.redirect(new URL(to, request.nextUrl), status);
}

export default async function middleware(request: NextRequest) {
  // Karakter khusus di alamat (%27, |, ^, dst.) membuat Next 15 + next-intl macet pada proxy internal; ditolak lebih awal.
  if (!OK_PATH.test(request.nextUrl.pathname)) return new NextResponse("Not Found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  const path = request.nextUrl.pathname, search = request.nextUrl.search;
  // Halaman statis vanilla (build 3D, venue live) disajikan dari public/; lihat lib/routing/legacy-static.ts.
  let legacy = legacyStatic(path);
  // Panel admin (/staff): tanpa cookie sesi diperlakukan seperti alamat acak (404 standar dari aplikasi), sehingga
  // keberadaannya tidak terbaca pemindai. Dengan cookie, route handler memeriksa admin di server.
  if (legacy?.type === "rewrite" && legacy.to.startsWith("/legacy-admin") && !hasSessionCookie(request.cookies.getAll().map((c) => c.name))) legacy = null;
  if (legacy) {
    if (legacy.type === "notfound") return new NextResponse("Not Found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    if (legacy.type === "redirect") return relRedirect(request, legacy.to + search);
    const r = NextResponse.rewrite(new URL(legacy.to + search, request.nextUrl));
    r.headers.set(cspHeaderName(), legacyCsp());
    return r;
  }
  // skipTrailingSlashRedirect aktif (alamat folder build 3D wajib bergaris miring), jadi garis miring akhir halaman
  // aplikasi dibuang di sini, setara perilaku bawaan Next. Location relatif agar tidak mengarah ke host internal.
  if (path.length > 1 && path.endsWith("/")) return relRedirect(request, (path.replace(/\/+$/, "") || "/") + search, 308);
  const nonce = makeNonce(), csp = buildCsp(nonce);
  const response = intl(request);
  alignHost(response, request);
  // Menyegarkan cookie sesi Supabase pada respons yang sama (tidak memblokir bila Supabase belum dikonfigurasi).
  await updateSession(request, response);
  // Cookie yang baru disegarkan juga diteruskan ke Server Components di permintaan yang sama (bukan hanya ke browser),
  // agar getUser() di server tidak memakai token lama yang sudah kedaluwarsa.
  const jar = new Map(request.cookies.getAll().map((c) => [c.name, c.value] as const));
  for (const c of response.cookies.getAll()) { if (c.value) jar.set(c.name, c.value); else jar.delete(c.name); }
  const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  // x-return-to: tujuan kembali setelah login untuk layout terlindung (layout tidak tahu path); dibersihkan safeNextPath.
  setRequestHeaders(response, request, { "x-nonce": nonce, "x-return-to": path + search, [cspHeaderName()]: csp, ...(cookie ? { cookie } : {}) });
  response.headers.set(cspHeaderName(), csp);
  return response;
}

export const config = {
  // Lewati API, aset Next, dan berkas statis
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
