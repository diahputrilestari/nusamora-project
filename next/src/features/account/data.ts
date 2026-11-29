import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/log/logger";
import { text } from "@/lib/security/url";

const log = createLogger("account");
export type Profile = { fullName: string; whatsapp: string };

/** Profil pengguna sendiri (RLS + filter id eksplisit). Gagal baca -> nilai kosong (form tetap bisa diisi). */
export const getMyProfile = cache(async (userId: string): Promise<Profile> => {
  try {
    const { data, error } = await (await createClient()).from("profiles").select("full_name,whatsapp").eq("id", userId).limit(1);
    if (error) { log.warn("profile_error", { code: error.code }); return { fullName: "", whatsapp: "" }; }
    const r = (Array.isArray(data) ? data[0] : null) as Record<string, unknown> | null;
    return { fullName: text(r?.full_name, 100), whatsapp: text(r?.whatsapp, 20) };
  } catch (e) {
    log.error("profile_exception", { err: e });
    return { fullName: "", whatsapp: "" };
  }
});
