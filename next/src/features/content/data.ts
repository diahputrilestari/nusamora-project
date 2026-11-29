import { cache } from "react";
import { createAnonClient } from "@/lib/supabase/anon";
import { createLogger } from "@/lib/log/logger";
import { isValidSlug } from "@/lib/routing/routes";
import { text } from "@/lib/security/url";

const log = createLogger("content");

export type ArticleSummary = { slug: string; title: string; excerpt: string; image: string; publishedAt: string | null; readMin: number };
export type Article = ArticleSummary & {
  body: string; seoTitle: string; seoDescription: string; canonical: string; ogImage: string; noindex: boolean; updatedAt: string | null;
  alternates: { lang: string; slug: string }[];
};
export type Faq = { title: string; body: string };

const iso = (v: unknown): string | null => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);

/** Daftar artikel terbit per bahasa (RPC publik `public_content_list`). */
export const getArticles = cache(async (lang: string, limit = 60): Promise<ArticleSummary[]> => {
  try {
    const { data, error } = await createAnonClient().rpc("public_content_list", { p_type: "article", p_lang: lang, p_limit: limit });
    if (error || !Array.isArray(data)) { if (error) log.warn("content_list_error", { code: error.code }); return []; }
    return data.map((c: Record<string, unknown>) => ({
      slug: text(c.slug, 120), title: text(c.title, 200), excerpt: text(c.excerpt, 400), image: text(c.image_url, 600),
      publishedAt: iso(c.published_at), readMin: typeof c.read_min === "number" ? c.read_min : 1,
    })).filter((c) => isValidSlug(c.slug) || /^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.slug));
  } catch (e) {
    log.error("content_list_exception", { err: e });
    return [];
  }
});

export const getArticle = cache(async (slug: string, lang: string): Promise<Article | null> => {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 120) return null;
  try {
    const { data, error } = await createAnonClient().rpc("public_content", { p_type: "article", p_slug: slug, p_lang: lang });
    if (error) { log.warn("content_error", { code: error.code }); return null; }
    if (!data || typeof data !== "object") return null;
    const c = data as Record<string, unknown>;
    const body = text(c.body, 60_000);
    return {
      slug: text(c.slug, 120), title: text(c.title, 200), excerpt: text(c.excerpt, 400), image: text(c.image_url, 600),
      publishedAt: iso(c.published_at), updatedAt: iso(c.updated_at), readMin: Math.max(1, Math.ceil(body.split(/\s+/).filter(Boolean).length / 200)),
      body, seoTitle: text(c.seo_title, 120), seoDescription: text(c.seo_description, 200), canonical: text(c.canonical_url, 500),
      ogImage: text(c.og_image_url, 600), noindex: c.noindex === true,
      alternates: Array.isArray(c.alternates) ? c.alternates.map((a: Record<string, unknown>) => ({ lang: text(a.lang, 5), slug: text(a.slug, 120) })).filter((a) => a.lang && a.slug) : [],
    };
  } catch (e) {
    log.error("content_exception", { err: e });
    return null;
  }
});

export const getFaqs = cache(async (lang: string): Promise<Faq[]> => {
  try {
    const { data, error } = await createAnonClient().rpc("public_content_list", { p_type: "faq", p_lang: lang, p_limit: 20 });
    if (error || !Array.isArray(data)) return [];
    return data.map((c: Record<string, unknown>) => ({ title: text(c.title, 200), body: text(c.body, 4000) })).filter((f) => f.title);
  } catch {
    return [];
  }
});
