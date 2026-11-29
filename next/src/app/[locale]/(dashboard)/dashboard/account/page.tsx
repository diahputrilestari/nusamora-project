import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/Card";
import { ChangePasswordForm } from "@/features/account/ChangePasswordForm";
import { ProfileForm } from "@/features/account/ProfileForm";
import { getMyProfile } from "@/features/account/data";
import { requireUser } from "@/lib/auth/session";
import { hrefFor, toLocale } from "@/lib/routing/routes";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Pengaturan akun: profil (nama, WhatsApp) + ganti kata sandi. Login diperiksa di server. */
export default async function AccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const user = await requireUser(locale, hrefFor("/dashboard/account", locale));
  const [t, profile] = await Promise.all([getTranslations("account"), getMyProfile(user.id)]);
  return (
    <div className="grid gap-6" data-testid="account">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold text-royal">{t("title")}</h1>
        <a href={hrefFor("/dashboard", locale)} className="text-sm font-semibold text-deep underline underline-offset-4">{t("back")}</a>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="grid gap-4"><h2 className="text-xl font-bold text-royal">{t("profile.title")}</h2><ProfileForm fullName={profile.fullName} whatsapp={profile.whatsapp} email={user.email ?? ""} /></Card>
        <Card className="grid gap-4"><h2 className="text-xl font-bold text-royal">{t("password.title")}</h2><ChangePasswordForm /></Card>
      </div>
    </div>
  );
}
