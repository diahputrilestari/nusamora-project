"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/log/logger";
import { safeNextPath } from "@/lib/auth/redirect";

/**
 * Server Action autentikasi. Next.js menolak Server Action lintas origin (pemeriksaan Origin vs Host bawaan),
 * sehingga tidak perlu token CSRF tambahan; cookie sesi @supabase/ssr ditulis server-side.
 * Pesan galat ke pengguna selalu generik (tidak membedakan email tidak terdaftar vs password salah).
 */
const log = createLogger("auth");
export type LoginState = { error?: "invalid" | "rate_limited" | "unavailable" | "input" } | undefined;

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const next = safeNextPath(form.get("next"), "/");
  if (!EMAIL.test(email) || password.length < 6 || password.length > 128) return { error: "input" };
  let sb: Awaited<ReturnType<typeof createClient>>;
  try { sb = await createClient(); } catch (e) { log.error("auth_client_unavailable", { err: e }); return { error: "unavailable" }; }
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    const status = (error as { status?: number }).status;
    log.info("auth_login_failed", { status: status ?? null });
    return { error: status === 429 ? "rate_limited" : status && status >= 500 ? "unavailable" : "invalid" };
  }
  log.info("auth_login_ok");
  redirect(next);
}

export async function logoutAction(form: FormData): Promise<void> {
  try {
    const sb = await createClient();
    await sb.auth.signOut({ scope: "local" });
  } catch (e) {
    log.warn("auth_logout_failed", { err: e });
  }
  redirect(form.get("locale") === "en" ? "/en" : "/");
}

export type RegisterState = { error?: "input" | "terms" | "rate_limited" | "unavailable"; sent?: boolean } | undefined;

/**
 * Registrasi lewat Supabase Auth (konfirmasi email -> /api/auth/callback). Respons sama untuk email baru maupun yang
 * sudah terdaftar (tidak membocorkan keberadaan akun). Metadata dibaca pemicu handle_new_user di database.
 */
export async function registerAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ");
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const whatsapp = String(form.get("whatsapp") ?? "").replace(/[\s-]/g, "");
  const plan = String(form.get("paket") ?? "");
  if (name.length < 2 || name.length > 80 || !EMAIL.test(email) || password.length < 8 || password.length > 128) return { error: "input" };
  if (whatsapp && !/^\+?[0-9]{8,15}$/.test(whatsapp)) return { error: "input" };
  if (form.get("terms") !== "on") return { error: "terms" };
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
  let sb: Awaited<ReturnType<typeof createClient>>;
  try { sb = await createClient(); } catch (e) { log.error("auth_client_unavailable", { err: e }); return { error: "unavailable" }; }
  const { error } = await sb.auth.signUp({
    email, password,
    options: {
      emailRedirectTo: site ? `${site}/api/auth/callback?next=/dashboard` : undefined,
      data: { full_name: name, ...(whatsapp ? { whatsapp } : {}), ...(["essential", "signature", "luxe"].includes(plan) ? { plan } : {}), terms: "true" },
    },
  });
  if (error) {
    const status = (error as { status?: number }).status;
    log.info("auth_register_failed", { status: status ?? null });
    if (status === 429) return { error: "rate_limited" };
    if (status && status >= 500) return { error: "unavailable" };
    if (status === 422 || status === 400) return { error: "input" };
  } else log.info("auth_register_ok");
  return { sent: true };
}
