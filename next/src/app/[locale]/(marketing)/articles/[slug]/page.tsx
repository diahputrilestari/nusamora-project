import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { JsonLd } from "@/components/seo/JsonLd";
import { siteUrl } from "@/config/site";
import { getArticle } from "@/features/content/data";
import { Markdown } from "@/features/content/Markdown";
import { plainText } from "@/lib/content/markdown";
import { hrefFor, toLocale, type Locale } from "@/lib/routing/routes";
import { articlePath } from "@/lib/seo/metadata";
import { httpsUrl, mediaUrl } from "@/lib/security/url";

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await params; const locale = toLocale(p.locale);
  const a = await getArticle(p.slug, locale);
  if (!a) return { title: "404", robots: { index: false } };
  const languages: Record<string, string> = { [locale]: articlePath(a.slug, locale) };
  for (const alt of a.alternates) if (alt.lang === "id" || alt.lang === "en") languages[alt.lang] = articlePath(alt.slug, alt.lang as Locale);
  const desc = a.seoDescription || a.excerpt || plainText(a.body).slice(0, 155);
  const img = mediaUrl(a.ogImage || a.image, process.env.NEXT_PUBLIC_SUPABASE_URL);
  return {
    title: a.seoTitle || a.title, description: desc,
    alternates: { canonical: httpsUrl(a.canonical) || articlePath(a.slug, locale), languages },
    openGraph: { type: "article", title: a.seoTitle || a.title, description: desc, ...(img ? { images: [img] } : {}), ...(a.publishedAt ? { publishedTime: a.publishedAt } : {}) },
    robots: a.noindex ? { index: false, follow: true } : undefined,
  };
}

export default async function ArticlePage({ params }: Props) {
  const p = await params; const locale = toLocale(p.locale);
  setRequestLocale(locale);
  const a = await getArticle(p.slug, locale);
  if (!a) notFound();
  const t = await getTranslations("articles");
  const img = mediaUrl(a.image, process.env.NEXT_PUBLIC_SUPABASE_URL);
  const url = `${siteUrl}${articlePath(a.slug, locale)}`;
  return (
    <article className="mx-auto max-w-3xl px-4 py-16" data-testid="article">
      <nav aria-label="breadcrumb" className="text-sm text-muted-purple">
        <Link href="/" className="hover:text-deep">{t("home")}</Link> / <Link href="/articles" className="hover:text-deep">{t("back")}</Link>
      </nav>
      <h1 className="mt-4 text-balance text-4xl font-bold text-royal">{a.title}</h1>
      <p className="mt-3 text-sm text-muted-purple">{t("readMin", { count: a.readMin })}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {img ? <img src={img} alt="" className="mt-8 w-full rounded-3xl object-cover" referrerPolicy="no-referrer" /> : null}
      <Markdown source={a.body} className="mt-8 grid gap-4 text-lg leading-relaxed text-midnight" />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Article", headline: a.title.slice(0, 110), description: a.excerpt || plainText(a.body).slice(0, 155),
        ...(img ? { image: [img] } : {}), ...(a.publishedAt ? { datePublished: a.publishedAt } : {}), ...(a.updatedAt ? { dateModified: a.updatedAt } : {}),
        mainEntityOfPage: url, publisher: { "@type": "Organization", name: "NusaMora", logo: { "@type": "ImageObject", url: `${siteUrl}/favicon.svg` } } }} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: t("home"), item: `${siteUrl}${hrefFor("/", locale)}` },
        { "@type": "ListItem", position: 2, name: t("back"), item: `${siteUrl}${hrefFor("/articles", locale)}` },
        { "@type": "ListItem", position: 3, name: a.title, item: url }] }} />
    </article>
  );
}
