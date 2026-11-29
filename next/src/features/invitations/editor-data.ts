import { cache } from "react";
import { createAnonClient } from "@/lib/supabase/anon";
import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/log/logger";
import { capsFrom, type Caps } from "@/lib/invitations/content";
import { isCategory, isPackage, type Category, type Package } from "@/lib/invitations/slug";
import { text } from "@/lib/security/url";

const log = createLogger("editor");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export type MyInvitation = {
  id: string; title: string; category: Category; templateId: string; packageType: Package | null; slug: string;
  status: string; eventDate: string; content: unknown; moderation: string; expiresAt: string | null;
};

/** Undangan milik pengguna (RLS + filter user_id eksplisit). Bukan milik pengguna -> null (404 seragam). */
export const getMyInvitation = cache(async (id: string, userId: string): Promise<MyInvitation | null> => {
  if (!isUuid(id)) return null;
  try {
    const { data, error } = await (await createClient()).from("invitations")
      .select("id,title,category,template_id,package_type,slug,status,event_date,content,moderation,expires_at")
      .eq("id", id).eq("user_id", userId).limit(1);
    if (error) { log.warn("invitation_error", { code: error.code }); return null; }
    const r = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : undefined;
    if (!r || r.id !== id) return null;
    return {
      id, title: text(r.title, 120), category: isCategory(r.category) ? r.category : "other", templateId: text(r.template_id, 60),
      packageType: isPackage(r.package_type) ? r.package_type : null, slug: text(r.slug, 40), status: text(r.status, 30),
      eventDate: typeof r.event_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.event_date) ? r.event_date : "",
      content: r.content && typeof r.content === "object" ? r.content : {}, moderation: text(r.moderation, 20),
      expiresAt: typeof r.expires_at === "string" ? r.expires_at : null,
    };
  } catch (e) {
    log.error("invitation_exception", { err: e });
    return null;
  }
});

/** Nama & kemampuan template (publik). */
export const getTemplateCaps = cache(async (slug: string): Promise<{ name: string; caps: Caps } | null> => {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return null;
  try {
    const { data, error } = await createAnonClient().from("templates").select("slug,name,capabilities").eq("slug", slug).limit(1);
    const t = !error && Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : undefined;
    return t ? { name: text(t.name, 80), caps: capsFrom(t.capabilities) } : null;
  } catch {
    return null;
  }
});
