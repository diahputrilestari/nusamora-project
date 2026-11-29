import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { updateSession } from "./lib/supabase/middleware";
import { buildCsp, cspHeaderName, makeNonce } from "./lib/security/csp";
import { OK_PATH } from "./lib/routing/routes";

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

export default async function middleware(request: NextRequest) {
  // Karakter khusus di alamat (%27, |, ^, dst.) membuat Next 15 + next-intl macet pada proxy internal; ditolak lebih awal.
  if (!OK_PATH.test(request.nextUrl.pathname)) return new NextResponse("Not Found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  const nonce = makeNonce(), csp = buildCsp(nonce);
  const response = intl(request);
  // Menyegarkan cookie sesi Supabase pada respons yang sama (tidak memblokir bila Supabase belum dikonfigurasi).
  await updateSession(request, response);
  // Cookie yang baru disegarkan juga diteruskan ke Server Components di permintaan yang sama (bukan hanya ke browser),
  // agar getUser() di server tidak memakai token lama yang sudah kedaluwarsa.
  const jar = new Map(request.cookies.getAll().map((c) => [c.name, c.value] as const));
  for (const c of response.cookies.getAll()) { if (c.value) jar.set(c.name, c.value); else jar.delete(c.name); }
  const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  setRequestHeaders(response, request, { "x-nonce": nonce, [cspHeaderName()]: csp, ...(cookie ? { cookie } : {}) });
  response.headers.set(cspHeaderName(), csp);
  return response;
}

export const config = {
  // Lewati API, aset Next, dan berkas statis
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
