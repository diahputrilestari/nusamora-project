"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { loginAction, type LoginState } from "./actions";

/** Formulir masuk (Client Component hanya karena status kirim/galat). Otentikasi terjadi di Server Action. */
export function LoginForm({ next }: { next: string }) {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, undefined);
  return (
    <form action={action} className="grid gap-4" noValidate data-testid="login-form">
      {state?.error ? <Alert tone="error">{t(`errors.${state.error}`)}</Alert> : null}
      <input type="hidden" name="next" value={next} />
      <Field label={t("email")} name="email" type="email" autoComplete="email" required maxLength={254} />
      <Field label={t("password")} name="password" type="password" autoComplete="current-password" required minLength={6} maxLength={128} />
      <Button type="submit" loading={pending} className="mt-2 w-full">{t("submit")}</Button>
    </form>
  );
}
