import { cache } from "react";
import { createAnonClient } from "@/lib/supabase/anon";
import { createLogger } from "@/lib/log/logger";
import { text } from "@/lib/security/url";

const log = createLogger("marketing");

export type Plan = {
  id: string; name: string; description: string; price: number; basePrice: number; discountName: string | null;
  durationDays: number | null; galleryLimit: number | null; uploadMaxMb: number; allow3d: boolean; allowLiveGuest: boolean; features: string[];
};
export type Template = { slug: string; name: string; description: string; thumbnail: string; packageType: string; categories: string[] };

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Paket aktif dengan harga efektif (diskon) dari RPC publik `public_plans`. Gagal -> [] (halaman tetap tampil). */
export const getPlans = cache(async (): Promise<Plan[]> => {
  try {
    const { data, error } = await createAnonClient().rpc("public_plans");
    if (error || !Array.isArray(data)) { if (error) log.warn("public_plans_error", { code: error.code }); return []; }
    return data.map((p: Record<string, unknown>) => ({
      id: text(p.id, 40), name: text(p.name, 60), description: text(p.description, 300),
      price: num(p.price) ?? 0, basePrice: num(p.base_price) ?? num(p.price) ?? 0,
      discountName: p.discount && typeof p.discount === "object" ? text((p.discount as Record<string, unknown>).name, 60) || null : null,
      durationDays: num(p.duration_days), galleryLimit: num(p.gallery_limit), uploadMaxMb: num(p.upload_max_mb) ?? 3,
      allow3d: p.allow_3d === true, allowLiveGuest: p.allow_live_guest === true,
      features: Array.isArray(p.features) ? p.features.map((f) => text(f, 120)).filter(Boolean).slice(0, 20) : [],
    })).filter((p) => p.id);
  } catch (e) {
    log.error("public_plans_exception", { err: e });
    return [];
  }
});

/** Template terbit (RLS "publik baca": status = 'published'). */
export const getTemplates = cache(async (): Promise<Template[]> => {
  try {
    const { data, error } = await createAnonClient().from("templates")
      .select("slug,name,description,thumbnail_url,package_type,categories,sort")
      .eq("status", "published").order("sort", { ascending: true }).limit(300);
    if (error || !data) { if (error) log.warn("templates_error", { code: error.code }); return []; }
    return data.map((t: Record<string, unknown>) => ({
      slug: text(t.slug, 60), name: text(t.name, 80), description: text(t.description, 300),
      thumbnail: text(t.thumbnail_url, 600), packageType: text(t.package_type, 20),
      categories: Array.isArray(t.categories) ? t.categories.map((c) => text(c, 40)).filter(Boolean) : [],
    })).filter((t) => t.slug);
  } catch (e) {
    log.error("templates_exception", { err: e });
    return [];
  }
});

export const formatPrice = (amount: number, locale: string): string =>
  new Intl.NumberFormat(locale === "en" ? "en-US" : "id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);
