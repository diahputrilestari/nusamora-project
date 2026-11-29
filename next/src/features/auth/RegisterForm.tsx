"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { mapAuthError, validateRegister, PASSWORD_MIN, type AuthErrorKind, type RegisterError } from "@/lib/auth/validate";
import { hrefFor, toLocale } from "@/lib/routing/routes";
import { TURNSTILE_SITE_KEY, Turnstile } from "./Turnstile";

const PLANS = ["essential", "signature", "luxe"];

/** Registrasi dari browser (IP pengguna + token CAPTCHA). Respons selalu generik: tidak membocorkan email terdaftar. */
export function RegisterForm({ plan }: { plan: string }) {
  const t = useTranslations("register");
  const locale = toLocale(useLocale());
  const sb = useMemo(() => createClient(), []);
  const [err, setErr] = useState<AuthErrorKind | RegisterError | null>(null);
  const [pending, setPending] = useState(false), [sent, setSent] = useState(false);
  const [token, setToken] = useState(""), [reset, setReset] = useState(0);
  const needCaptcha = !!TURNSTILE_SITE_KEY;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v = validateRegister({
      name: String(fd.get("name") ?? ""), email: String(fd.get("email") ?? ""), password: String(fd.get("password") ?? ""),
      whatsapp: String(fd.get("whatsapp") ?? ""), plan: PLANS.includes(plan) ? plan : "", terms: fd.get("terms") === "on",
    });
    if (!v.ok) { setErr(v.error); return; }
    if (needCaptcha && !token) { setErr("captcha"); return; }
    setPending(true); setErr(null);
    const next = encodeURIComponent(hrefFor("/dashboard", locale));
    const { error } = await sb.auth.signUp({
      email: v.value.email, password: v.value.password,
      options: {
        emailRedirectTo: `${window.location.origin}/api/auth/callback?next=${next}`,
        data: { full_name: v.value.name, ...(v.value.whatsapp ? { whatsapp: v.value.whatsapp } : {}), ...(v.value.plan ? { plan: v.value.plan } : {}), terms: "true" },
        ...(token ? { captchaToken: token } : {}),
      },
    }).catch(() => ({ error: { status: 503 } as { status: number } }));
    setPending(false); setReset((x) => x + 1);
    const kind = mapAuthError(error);
    // "invalid"/"input" dari server (mis. email sudah terdaftar) tetap dijawab generik
    if (kind === "rate_limited" || kind === "captcha" || kind === "unavailable" || kind === "weak_password") { setErr(kind); return; }
    setSent(true);
  }

  if (sent) return <Alert tone="success" className="text-base">{t("sent")}</Alert>;
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate data-testid="register-form">
      {err ? <Alert tone="error">{t(`errors.${err}`, { min: PASSWORD_MIN })}</Alert> : null}
      <Field label={t("name")} name="name" autoComplete="name" required maxLength={80} />
      <Field label={t("email")} name="email" type="email" autoComplete="email" required maxLength={254} />
      <Field label={t("password")} name="password" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN} maxLength={128} hint={t("passwordHint", { min: PASSWORD_MIN })} />
      <Field label={t("whatsapp")} name="whatsapp" type="tel" autoComplete="tel" maxLength={20} />
      <label className="flex items-start gap-2 text-sm text-midnight">
        <input type="checkbox" name="terms" className="mt-1 h-4 w-4 accent-deep" required />
        <span>{t("terms")}</span>
      </label>
      <Turnstile onToken={setToken} resetKey={reset} action="signup" />
      <Button type="submit" loading={pending} disabled={needCaptcha && !token} className="mt-2 w-full">{t("submit")}</Button>
    </form>
  );
}
