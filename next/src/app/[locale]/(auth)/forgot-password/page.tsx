import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/Card";
import { ForgotPasswordForm } from "@/features/auth/ForgotPasswordForm";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/lib/routing/routes";

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "forgot" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function ForgotPasswordPage({ params }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("forgot");
  return (
    <section className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-center text-3xl font-bold text-royal">{t("title")}</h1>
      <p className="mt-2 text-center text-muted-purple">{t("lead")}</p>
      <Card className="mt-8"><ForgotPasswordForm /></Card>
      <p className="mt-6 text-center text-sm"><Link href="/login" className="font-semibold text-deep underline underline-offset-4">{t("back")}</Link></p>
    </section>
  );
}
