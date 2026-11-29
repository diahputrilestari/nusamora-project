import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site";
import { getArticles } from "@/features/content/data";
import { hrefFor, LOCALES } from "@/lib/routing/routes";
import { articlePath } from "@/lib/seo/metadata";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

/** Sitemap: halaman publik (id + en, dengan hreflang) dan artikel terbit per bahasa. Undangan tidak dimasukkan. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = (["/", "/pricing", "/templates", "/articles"] as const).map((r) => ({
    url: `${siteUrl}${hrefFor(r, "id") === "/" ? "" : hrefFor(r, "id")}`,
    changeFrequency: "weekly" as const,
    alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `${siteUrl}${hrefFor(r, l) === "/" ? "" : hrefFor(r, l)}`])) },
  }));
  const articles = (await Promise.all(LOCALES.map(async (l) => (await getArticles(l, 200)).map((a) => ({
    url: `${siteUrl}${articlePath(a.slug, l)}`, lastModified: a.publishedAt ?? undefined, changeFrequency: "monthly" as const,
  }))))).flat();
  return [...pages, ...articles];
}
