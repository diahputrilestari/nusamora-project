"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/log/logger";

/**
 * Server Action Auth yang tersisa: keluar. Login, registrasi, dan lupa sandi sengaja dikirim dari BROWSER langsung ke
 * Supabase Auth (lihat LoginForm/RegisterForm/ForgotPasswordForm): bila lewat server, Supabase menghitung batas per-IP
 * terhadap IP server sehingga satu penyerang bisa memblokir login semua pengguna, dan token CAPTCHA tidak sampai.
 */
const log = createLogger("auth");

export async function logoutAction(form: FormData): Promise<void> {
  try {
    const sb = await createClient();
    await sb.auth.signOut({ scope: "local" });
  } catch (e) {
    log.warn("auth_logout_failed", { err: e });
  }
  redirect(form.get("locale") === "en" ? "/en" : "/");
}
