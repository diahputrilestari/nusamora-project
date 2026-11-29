import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PlanCards } from "@/features/marketing/PlanCards";
import { getPlans } from "@/features/marketing/data";
import { toLocale } from "@/lib/routing/routes";
import { alternatesFor } from "@/lib/seo/metadata";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "pricing" });
  return { title: t("title"), description: t("subtitle"), alternates: alternatesFor("/pricing", locale) };
}

export default async function PricingPage({ params }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const [t, plans] = await Promise.all([getTranslations("pricing"), getPlans()]);
  return (
    <section className="mx-auto max-w-6xl px-4 py-16">
      <h1 className="text-4xl font-bold text-royal">{t("title")}</h1>
      <p className="mt-3 max-w-2xl text-muted-purple">{t("subtitle")}</p>
      <div className="mt-10"><PlanCards plans={plans} locale={locale} /></div>
    </section>
  );
}
