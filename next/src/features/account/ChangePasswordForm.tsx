"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { PASSWORD_MIN, validateNewPassword } from "@/lib/auth/validate";
import { createClient } from "@/lib/supabase/client";

const inputCls = "w-full rounded-xl border border-soft-lilac bg-white px-3.5 py-2.5 text-base text-midnight outline-none focus-visible:border-primary";
type Err = "password" | "mismatch" | "same_password" | "weak_password" | "reauth" | "failed";

/** Ganti sandi dari browser (sesi cookie pengguna) lewat Supabase Auth updateUser. */
export function ChangePasswordForm() {
  const t = useTranslations("account");
  const [err, setErr] = useState<Err | null>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget, fd = new FormData(f);
    const pw = String(fd.get("password") ?? ""), confirm = String(fd.get("confirm") ?? "");
    setOk(false);
    const v = validateNewPassword(pw, confirm);
    if (v) { setErr(v); return; }
    setBusy(true); setErr(null);
    try {
      const { error } = await createClient().auth.updateUser({ password: pw });
      if (error) {
        const code = (error as { code?: string }).code ?? "";
        setErr(code === "same_password" ? "same_password" : code === "weak_password" ? "weak_password" : code === "reauthentication_needed" ? "reauth" : "failed");
        return;
      }
      f.reset(); setOk(true);
    } catch { setErr("failed"); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={onSubmit} className="grid gap-4" data-testid="password-form" noValidate>
      {ok ? <Alert tone="success">{t("password.saved")}</Alert> : null}
      {err ? <Alert tone="error">{t(`password.errors.${err}`, { min: PASSWORD_MIN })}</Alert> : null}
      <label className="grid gap-1.5 text-sm font-medium text-midnight">{t("password.new")}
        <input name="password" type="password" className={inputCls} minLength={PASSWORD_MIN} maxLength={128} autoComplete="new-password" required />
        <span className="text-xs font-normal text-muted-purple">{t("password.hint", { min: PASSWORD_MIN })}</span>
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-midnight">{t("password.confirm")}
        <input name="confirm" type="password" className={inputCls} maxLength={128} autoComplete="new-password" required />
      </label>
      <div><Button type="submit" disabled={busy}>{busy ? t("password.saving") : t("password.save")}</Button></div>
    </form>
  );
}
