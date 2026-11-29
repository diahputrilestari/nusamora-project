import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/Card";
import { Link, redirect } from "@/i18n/navigation";
import { RegisterForm } from "@/features/auth/RegisterForm";
import { getCurrentUser } from "@/lib/auth/session";
import { toLocale } from "@/lib/routing/routes";
import { alternatesFor } from "@/lib/seo/metadata";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ paket?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "register" });
  return { title: t("title"), alternates: alternatesFor("/register", locale), robots: { index: false, follow: true } };
}

export default async function RegisterPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  if (await getCurrentUser()) redirect({ href: "/dashboard", locale });
  const raw = (await searchParams).paket;
  const plan = ["essential", "signature", "luxe"].includes(String(Array.isArray(raw) ? raw[0] : raw)) ? String(Array.isArray(raw) ? raw[0] : raw) : "";
  const t = await getTranslations("register");
  return (
    <section className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-center text-3xl font-bold text-royal">{t("title")}</h1>
      <p className="mt-2 text-center text-muted-purple">{t("subtitle")}</p>
      <Card className="mt-8"><RegisterForm plan={plan} /></Card>
      <p className="mt-6 text-center text-sm"><Link href="/login" className="font-semibold text-deep underline underline-offset-4">{t("haveAccount")}</Link></p>
    </section>
  );
}
