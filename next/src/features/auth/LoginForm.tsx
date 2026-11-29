"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { mapAuthError, normEmail, validateLogin, type AuthErrorKind } from "@/lib/auth/validate";
import { TURNSTILE_SITE_KEY, Turnstile } from "./Turnstile";

/**
 * Formulir masuk. Login dikirim dari BROWSER langsung ke Supabase Auth (bukan Server Action) agar batas per-IP Supabase
 * memakai IP pengguna, bukan IP server, dan token CAPTCHA ikut terkirim. Sesi ditulis ke cookie oleh @supabase/ssr.
 */
export function LoginForm({ next }: { next: string }) {
  const t = useTranslations("auth");
  const sb = useMemo(() => createClient(), []);
  const [err, setErr] = useState<AuthErrorKind | null>(null);
  const [pending, setPending] = useState(false);
  const [token, setToken] = useState(""), [reset, setReset] = useState(0);
  const needCaptcha = !!TURNSTILE_SITE_KEY;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = normEmail(String(fd.get("email") ?? "")), password = String(fd.get("password") ?? "");
    if (validateLogin(email, password)) { setErr("input"); return; }
    if (needCaptcha && !token) { setErr("captcha"); return; }
    setPending(true); setErr(null);
    const { error } = await sb.auth.signInWithPassword({ email, password, options: token ? { captchaToken: token } : undefined })
      .catch(() => ({ error: { status: 503 } as { status: number } }));
    if (error) { setErr(mapAuthError(error) ?? "invalid"); setPending(false); setReset((x) => x + 1); return; }
    window.location.assign(next);
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate data-testid="login-form">
      {err ? <Alert tone="error">{t(`errors.${err}`)}</Alert> : null}
      {/* tujuan setelah masuk (sudah dibersihkan server oleh safeNextPath); dipakai uji open-redirect */}
      <input type="hidden" name="next" value={next} readOnly />
      <Field label={t("email")} name="email" type="email" autoComplete="email" required maxLength={254} />
      <Field label={t("password")} name="password" type="password" autoComplete="current-password" required maxLength={128} />
      <Turnstile onToken={setToken} resetKey={reset} action="login" />
      <Button type="submit" loading={pending} disabled={needCaptcha && !token} className="mt-2 w-full">{t("submit")}</Button>
    </form>
  );
}
