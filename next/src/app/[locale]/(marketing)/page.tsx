import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Card } from "@/components/ui/Card";
import { JsonLd } from "@/components/seo/JsonLd";
import { siteUrl } from "@/config/site";
import { getFaqs } from "@/features/content/data";
import { Markdown } from "@/features/content/Markdown";
import { PlanCards } from "@/features/marketing/PlanCards";
import { TemplateGrid } from "@/features/marketing/TemplateGrid";
import { getPlans, getTemplates } from "@/features/marketing/data";
import { toLocale } from "@/lib/routing/routes";
import { alternatesFor } from "@/lib/seo/metadata";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  return { alternates: alternatesFor("/", locale) };
}

/** Beranda: Server Component; data paket, template, dan FAQ diambil di server dari RPC/RLS publik. */
export default async function HomePage({ params }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const [t, th, plans, templates, faqs] = await Promise.all([
    getTranslations("hero"), getTranslations("home"), getPlans(), getTemplates(), getFaqs(locale),
  ]);
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Organization", name: "NusaMora", url: siteUrl, logo: `${siteUrl}/favicon.svg` }} />
      <section className="mx-auto max-w-6xl px-4 py-20 text-center">
        <h1 className="text-balance text-4xl font-bold text-royal sm:text-6xl">{t("title")}</h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-muted-purple">{t("description")}</p>
        <Link href="/register" className="mt-8 inline-flex rounded-full bg-deep px-6 py-3 font-semibold text-white hover:bg-royal" data-testid="hero-cta">{t("cta")}</Link>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12" aria-labelledby="h-ev">
        <h2 id="h-ev" className="text-3xl font-bold text-royal">{th("eventsTitle")}</h2>
        <p className="mt-3 max-w-2xl text-muted-purple">{th("events")}</p>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12" aria-labelledby="h-steps">
        <h2 id="h-steps" className="text-3xl font-bold text-royal">{th("stepsTitle")}</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-3">
          {(["step1", "step2", "step3"] as const).map((k, i) => (
            <li key={k}><Card><p className="font-display text-3xl text-primary">{i + 1}</p><p className="mt-2 font-semibold text-midnight">{th(k)}</p></Card></li>
          ))}
        </ol>
      </section>

      {templates.length ? (
        <section className="mx-auto max-w-6xl px-4 py-12" aria-labelledby="h-tpl">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="h-tpl" className="text-3xl font-bold text-royal">{th("templatesTitle")}</h2>
            <Link href="/templates" className="font-semibold text-deep underline underline-offset-4">{th("allTemplates")}</Link>
          </div>
          <div className="mt-6"><TemplateGrid templates={templates.slice(0, 6)} locale={locale} /></div>
        </section>
      ) : null}

      <section className="mx-auto max-w-6xl px-4 py-12" aria-labelledby="h-harga">
        <h2 id="h-harga" className="text-3xl font-bold text-royal">{th("pricingTitle")}</h2>
        <div className="mt-6"><PlanCards plans={plans} locale={locale} /></div>
      </section>

      {faqs.length ? (
        <section className="mx-auto max-w-3xl px-4 py-12" aria-labelledby="h-faq">
          <h2 id="h-faq" className="text-3xl font-bold text-royal">{th("faqTitle")}</h2>
          <div className="mt-6 grid gap-3">
            {faqs.map((f, i) => (
              <details key={i} className="rounded-2xl border border-soft-lilac bg-white p-4">
                <summary className="cursor-pointer font-semibold text-midnight">{f.title}</summary>
                <Markdown source={f.body} className="mt-3 grid gap-3 text-muted-purple" />
              </details>
            ))}
          </div>
          <JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.title, acceptedAnswer: { "@type": "Answer", text: f.body.slice(0, 1000) } })) }} />
        </section>
      ) : null}

      <section className="mx-auto max-w-6xl px-4 py-20 text-center">
        <h2 className="text-3xl font-bold text-royal">{th("finalTitle")}</h2>
        <Link href="/register" className="mt-6 inline-flex rounded-full bg-deep px-6 py-3 font-semibold text-white hover:bg-royal">{th("finalCta")}</Link>
      </section>
    </>
  );
}
