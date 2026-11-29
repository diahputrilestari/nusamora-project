"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { EMAIL_RE, mapAuthError, normEmail, type AuthErrorKind } from "@/lib/auth/validate";
import { hrefFor, toLocale } from "@/lib/routing/routes";
import { TURNSTILE_SITE_KEY, Turnstile } from "./Turnstile";

/** Minta tautan atur ulang sandi. Jawaban selalu sama apakah email terdaftar atau tidak. */
export function ForgotPasswordForm() {
  const t = useTranslations("forgot");
  const locale = toLocale(useLocale());
  const sb = useMemo(() => createClient(), []);
  const [err, setErr] = useState<AuthErrorKind | null>(null);
  const [pending, setPending] = useState(false), [sent, setSent] = useState(false);
  const [token, setToken] = useState(""), [reset, setReset] = useState(0);
  const needCaptcha = !!TURNSTILE_SITE_KEY;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = normEmail(String(new FormData(e.currentTarget).get("email") ?? ""));
    if (!EMAIL_RE.test(email)) { setErr("input"); return; }
    if (needCaptcha && !token) { setErr("captcha"); return; }
    setPending(true); setErr(null);
    const next = encodeURIComponent(hrefFor("/reset-password", locale));
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/api/auth/callback?next=${next}`, ...(token ? { captchaToken: token } : {}),
    }).catch(() => ({ error: { status: 503 } as { status: number } }));
    setPending(false); setReset((x) => x + 1);
    const kind = mapAuthError(error);
    if (kind === "rate_limited" || kind === "captcha" || kind === "unavailable") { setErr(kind); return; }
    setSent(true);
  }

  if (sent) return <Alert tone="success" className="text-base" >{t("sent")}</Alert>;
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate data-testid="forgot-form">
      {err ? <Alert tone="error">{t(`errors.${err}`)}</Alert> : null}
      <Field label={t("email")} name="email" type="email" autoComplete="email" required maxLength={254} />
      <Turnstile onToken={setToken} resetKey={reset} action="recover" />
      <Button type="submit" loading={pending} disabled={needCaptcha && !token} className="mt-2 w-full">{t("submit")}</Button>
    </form>
  );
}
