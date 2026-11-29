"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { registerAction, type RegisterState } from "./actions";

export function RegisterForm({ plan }: { plan: string }) {
  const t = useTranslations("register");
  const [state, action, pending] = useActionState<RegisterState, FormData>(registerAction, undefined);
  // React 19 mengosongkan form setelah `action={...}`; kirim lewat onSubmit agar isian tetap ada saat validasi server gagal.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); };
  if (state?.sent) return <Alert tone="success" className="text-base">{t("sent")}</Alert>;
  return (
    <form action={action} onSubmit={onSubmit} className="grid gap-4" noValidate data-testid="register-form">
      {state?.error ? <Alert tone="error">{t(`errors.${state.error}`)}</Alert> : null}
      <input type="hidden" name="paket" value={plan} />
      <Field label={t("name")} name="name" autoComplete="name" required maxLength={80} />
      <Field label={t("email")} name="email" type="email" autoComplete="email" required maxLength={254} />
      <Field label={t("password")} name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} hint={t("passwordHint")} />
      <Field label={t("whatsapp")} name="whatsapp" type="tel" autoComplete="tel" maxLength={20} />
      <label className="flex items-start gap-2 text-sm text-midnight">
        <input type="checkbox" name="terms" className="mt-1 h-4 w-4 accent-deep" required />
        <span>{t("terms")}</span>
      </label>
      <Button type="submit" loading={pending} className="mt-2 w-full">{t("submit")}</Button>
    </form>
  );
}
