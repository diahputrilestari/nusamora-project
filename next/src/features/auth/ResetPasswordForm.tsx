"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { mapAuthError, validateNewPassword, PASSWORD_MIN } from "@/lib/auth/validate";

/** Atur sandi baru untuk sesi yang sedang masuk (termasuk sesi dari tautan pemulihan). */
export function ResetPasswordForm({ done }: { done: string }) {
  const t = useTranslations("resetPassword");
  const sb = useMemo(() => createClient(), []);
  const [err, setErr] = useState<string | null>(null), [pending, setPending] = useState(false), [ok, setOk] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const pw = String(fd.get("password") ?? ""), confirm = String(fd.get("confirm") ?? "");
    const v = validateNewPassword(pw, confirm);
    if (v) { setErr(v); return; }
    setPending(true); setErr(null);
    const { error } = await sb.auth.updateUser({ password: pw }).catch(() => ({ error: { status: 503 } as { status: number } }));
    setPending(false);
    if (error) { const k = mapAuthError(error); setErr(k === "invalid" || k === "input" ? "failed" : (k ?? "failed")); return; }
    setOk(true);
  }

  if (ok) return <div className="grid gap-4"><Alert tone="success">{t("done")}</Alert><a href={done} className="inline-flex justify-center rounded-full bg-deep px-5 py-2.5 text-sm font-semibold text-white">{t("toDashboard")}</a></div>;
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate data-testid="reset-form">
      {err ? <Alert tone="error">{t(`errors.${err}`, { min: PASSWORD_MIN })}</Alert> : null}
      <Field label={t("password")} name="password" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN} maxLength={128} hint={t("hint", { min: PASSWORD_MIN })} />
      <Field label={t("confirm")} name="confirm" type="password" autoComplete="new-password" required maxLength={128} />
      <Button type="submit" loading={pending} className="mt-2 w-full">{t("submit")}</Button>
    </form>
  );
}
