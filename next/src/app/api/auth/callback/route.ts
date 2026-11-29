import type { NextRequest } from "next/server";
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
  // Location RELATIF: di server standalone di balik proxy Hostinger, origin req.url bisa berupa host internal
  // (localhost:PORT), sehingga redirect absolut dari url.origin akan mengarah ke alamat yang salah.
  const go = (to: string) => new Response(null, { status: 307, headers: { Location: to, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  const fail = "/login?error=callback";
  if (!code || code.length > 512) return go(fail);
  try {
    const sb = await createClient();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (error) { log.info("auth_callback_failed", { status: (error as { status?: number }).status ?? null }); return go(fail); }
  } catch (e) {
    log.error("auth_callback_exception", { err: e });
    return go(fail);
  }
  return go(next);
}
