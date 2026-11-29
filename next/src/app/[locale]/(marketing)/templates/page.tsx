import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { TemplateGrid } from "@/features/marketing/TemplateGrid";
import { getTemplates } from "@/features/marketing/data";
import { toLocale } from "@/lib/routing/routes";
import { alternatesFor } from "@/lib/seo/metadata";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ paket?: string | string[] }> };
const PKGS = ["essential", "signature", "luxe"] as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "templates" });
  return { title: t("title"), description: t("subtitle"), alternates: alternatesFor("/templates", locale) };
}

/** Galeri template; filter paket lewat ?paket= (diproses di server, divalidasi daftar putih). */
export default async function TemplatesPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const raw = (await searchParams).paket;
  const pkg = (PKGS as readonly string[]).includes(String(Array.isArray(raw) ? raw[0] : raw)) ? (String(Array.isArray(raw) ? raw[0] : raw) as (typeof PKGS)[number]) : null;
  const [t, all] = await Promise.all([getTranslations("templates"), getTemplates()]);
  const list = pkg ? all.filter((x) => x.packageType === pkg) : all;
  const tab = (active: boolean) => `rounded-full px-4 py-2 text-sm font-semibold ${active ? "bg-deep text-white" : "bg-pale text-deep hover:bg-soft-lilac"}`;
  return (
    <section className="mx-auto max-w-6xl px-4 py-16">
      <h1 className="text-4xl font-bold text-royal">{t("title")}</h1>
      <p className="mt-3 text-muted-purple">{t("subtitle")}</p>
      <nav className="mt-8 flex flex-wrap gap-2" aria-label={t("title")}>
        <Link href="/templates" className={tab(!pkg)} aria-current={!pkg ? "page" : undefined}>{t("all")}</Link>
        {PKGS.map((p) => <Link key={p} href={{ pathname: "/templates", query: { paket: p } }} className={tab(pkg === p)} aria-current={pkg === p ? "page" : undefined}>{t(`package.${p}`)}</Link>)}
      </nav>
      <div className="mt-8"><TemplateGrid templates={list} locale={locale} /></div>
    </section>
  );
}
