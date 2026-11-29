"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { updateProfileAction, type ProfileState } from "./actions";

const inputCls = "w-full rounded-xl border border-soft-lilac bg-white px-3.5 py-2.5 text-base text-midnight outline-none focus-visible:border-primary";

export function ProfileForm({ fullName, whatsapp, email }: { fullName: string; whatsapp: string; email: string }) {
  const t = useTranslations("account");
  const [state, action, pending] = useActionState<ProfileState, FormData>(updateProfileAction, undefined);
  return (
    <form action={action} className="grid gap-4" data-testid="profile-form" noValidate>
      {state?.ok ? <Alert tone="success">{t("profile.saved")}</Alert> : null}
      {state?.error ? <Alert tone="error">{t(`profile.errors.${state.error}`)}</Alert> : null}
      <label className="grid gap-1.5 text-sm font-medium text-midnight">{t("profile.email")}
        <input className={`${inputCls} bg-pale`} value={email} readOnly aria-readonly="true" />
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-midnight">{t("profile.name")}
        <input name="fullName" className={inputCls} defaultValue={fullName} maxLength={100} required autoComplete="name" />
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-midnight">{t("profile.whatsapp")}
        <input name="whatsapp" className={inputCls} defaultValue={whatsapp} maxLength={20} inputMode="tel" autoComplete="tel" placeholder="0812xxxxxxx" />
      </label>
      <div><Button type="submit" disabled={pending}>{pending ? t("profile.saving") : t("profile.save")}</Button></div>
    </form>
  );
}
