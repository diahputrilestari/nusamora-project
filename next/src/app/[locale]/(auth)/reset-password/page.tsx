import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/Card";
import { ResetPasswordForm } from "@/features/auth/ResetPasswordForm";
import { requireUser } from "@/lib/auth/session";
import { hrefFor, toLocale } from "@/lib/routing/routes";

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "resetPassword" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** Halaman tujuan tautan pemulihan (setelah /api/auth/callback menukar kode menjadi sesi). Wajib sesi, dicek di server. */
export default async function ResetPasswordPage({ params }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  await requireUser(locale, hrefFor("/reset-password", locale));
  const t = await getTranslations("resetPassword");
  return (
    <section className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-center text-3xl font-bold text-royal">{t("title")}</h1>
      <p className="mt-2 text-center text-muted-purple">{t("lead")}</p>
      <Card className="mt-8"><ResetPasswordForm done={hrefFor("/dashboard", locale)} /></Card>
    </section>
  );
}
