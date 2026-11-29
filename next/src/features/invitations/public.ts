import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/config/env";
import { isReservedSegment, isValidSlug } from "@/lib/routing/routes";
import { createLogger } from "@/lib/log/logger";

const log = createLogger("invitation");

/** Bentuk data dari RPC `get_public_invitation` (backend/payment-schema.sql). `content` berasal dari editor dan TIDAK dipercaya. */
export type PublicInvitation = {
  title: string;
  template_id: string | null;
  category: string | null;
  event_date: string | null;
  experience: string;
  liveGuest: boolean;
  content: Record<string, unknown>;
  expires_at: string | null;
};


/**
 * Mengambil undangan publik (hanya yang aktif, belum kedaluwarsa, tidak di-takedown; disaring di DB).
 * Memakai kunci anon tanpa sesi/cookie. Semua kegagalan (env kosong, jaringan, tidak tersedia) menjadi `null`
 * sehingga halaman memberi 404 seragam dan tidak membocorkan penyebabnya. Di-cache per permintaan.
 */
export const getPublicInvitation = cache(async (slug: string): Promise<PublicInvitation | null> => {
  if (!isValidSlug(slug) || isReservedSegment(slug)) return null;
  try {
    const { url, anonKey } = publicEnv();
    const sb = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data, error } = await sb.rpc("get_public_invitation", { p_slug: slug });
    if (error) { log.warn("public_invitation_rpc_error", { code: error.code }); return null; }
    if (!data || typeof data !== "object" || "error" in (data as object)) return null;
    return data as PublicInvitation;
  } catch (e) {
    log.error("public_invitation_exception", { err: e });
    return null;
  }
});

export { httpsUrl, mediaUrl, text } from "@/lib/security/url";
export const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
