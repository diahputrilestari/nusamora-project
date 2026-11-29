import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getArticles } from "@/features/content/data";
import { mediaUrl } from "@/lib/security/url";
import { toLocale } from "@/lib/routing/routes";
import { alternatesFor } from "@/lib/seo/metadata";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "articles" });
  return { title: t("title"), description: t("subtitle"), alternates: alternatesFor("/articles", locale) };
}

export default async function ArticlesPage({ params }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const [t, list] = await Promise.all([getTranslations("articles"), getArticles(locale)]);
  const fmt = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" });
  return (
    <section className="mx-auto max-w-6xl px-4 py-16">
      <h1 className="text-4xl font-bold text-royal">{t("title")}</h1>
      <p className="mt-3 text-muted-purple">{t("subtitle")}</p>
      {list.length ? (
        <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-testid="article-list">
          {list.map((a) => {
            const img = mediaUrl(a.image, process.env.NEXT_PUBLIC_SUPABASE_URL);
            return (
              <li key={a.slug} className="overflow-hidden rounded-[var(--radius-card)] border border-soft-lilac bg-white">
                <Link href={{ pathname: "/articles/[slug]", params: { slug: a.slug } }} className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {img ? <img src={img} alt="" loading="lazy" decoding="async" className="aspect-[16/9] w-full object-cover" referrerPolicy="no-referrer" /> : null}
                  <div className="p-4">
                    <h2 className="font-display text-xl text-royal">{a.title}</h2>
                    {a.excerpt ? <p className="mt-2 line-clamp-3 text-sm text-muted-purple">{a.excerpt}</p> : null}
                    <p className="mt-3 text-xs text-muted-purple">{a.publishedAt ? fmt.format(new Date(a.publishedAt)) + " · " : ""}{t("readMin", { count: a.readMin })}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <p className="mt-10 text-muted-purple">{t("empty")}</p>}
    </section>
  );
}
