import { cache } from "react";
import { createAnonClient } from "@/lib/supabase/anon";
import { createLogger } from "@/lib/log/logger";
import { isValidSlug } from "@/lib/routing/routes";
import { isCategory, type Category } from "@/lib/invitations/slug";
import { text } from "@/lib/security/url";

const log = createLogger("invitations");

export type TemplateInfo = { slug: string; name: string; packageType: string; categories: Category[]; thumbnail: string };
export type Theme = { slug: string; name: string; description: string };

/** Satu template terbit (data publik, klien anon). Slug tidak valid -> null tanpa query. */
export const getTemplate = cache(async (slug: string): Promise<TemplateInfo | null> => {
  if (!isValidSlug(slug)) return null;
  try {
    const { data, error } = await createAnonClient().from("templates")
      .select("slug,name,package_type,categories,thumbnail_url").eq("slug", slug).eq("status", "published").limit(1);
    if (error) { log.warn("template_error", { code: error.code }); return null; }
    const t = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : undefined;
    if (!t || t.slug !== slug) return null;
    return {
      slug, name: text(t.name, 80), packageType: text(t.package_type, 20), thumbnail: text(t.thumbnail_url, 600),
      categories: (Array.isArray(t.categories) ? t.categories : []).filter(isCategory),
    };
  } catch (e) {
    log.error("template_exception", { err: e });
    return null;
  }
});

/** Tema yang diaktifkan untuk template (RPC publik get_template_themes). */
export const getTemplateThemes = cache(async (slug: string): Promise<Theme[]> => {
  if (!isValidSlug(slug)) return [];
  try {
    const { data, error } = await createAnonClient().rpc("get_template_themes", { p_templates: [slug] });
    if (error || !data || typeof data !== "object") return [];
    const list = (data as Record<string, unknown>)[slug];
    return (Array.isArray(list) ? list : []).map((x: Record<string, unknown>) => ({
      slug: text(x.slug, 60), name: text(x.name, 80), description: text(x.description, 300),
    })).filter((x) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(x.slug));
  } catch {
    return [];
  }
});
