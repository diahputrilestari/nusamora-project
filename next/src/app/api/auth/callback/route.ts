import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth/redirect";
import { createLogger } from "@/lib/log/logger";

export const dynamic = "force-dynamic";
const log = createLogger("auth");

/**
 * Callback PKCE Supabase Auth (konfirmasi email, tautan reset password, OAuth kelak). Menukar `code` dengan sesi
 * (cookie ditulis server-side), lalu mengalihkan ke `next` yang sudah dibersihkan. `code` tidak pernah dicatat.
 */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = safeNextPath(url.searchParams.get("next"), "/dashboard");
  const fail = new URL("/login?error=callback", url.origin);
  if (!code || code.length > 512) return NextResponse.redirect(fail, { headers: { "Cache-Control": "no-store" } });
  try {
    const sb = await createClient();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (error) { log.info("auth_callback_failed", { status: (error as { status?: number }).status ?? null }); return NextResponse.redirect(fail); }
  } catch (e) {
    log.error("auth_callback_exception", { err: e });
    return NextResponse.redirect(fail);
  }
  return NextResponse.redirect(new URL(next, url.origin), { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
