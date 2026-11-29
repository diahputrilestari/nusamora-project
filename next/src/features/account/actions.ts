"use server";

import { getCurrentUser } from "@/lib/auth/session";
import { validateProfile, type ProfileError } from "@/lib/account/validate";
import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/log/logger";

const log = createLogger("account");
export type ProfileState = { ok?: true; error?: ProfileError | "auth" | "failed"; at?: number } | undefined;

/** Simpan nama + WhatsApp. Hanya baris milik sendiri (RLS profiles + filter id); kolom lain (peran, status) tidak disentuh. */
export async function updateProfileAction(_prev: ProfileState, fd: FormData): Promise<ProfileState> {
  const v = validateProfile(String(fd.get("fullName") ?? ""), String(fd.get("whatsapp") ?? ""));
  if (!v.ok) return { error: v.error, at: Date.now() };
  const user = await getCurrentUser();
  if (!user) return { error: "auth", at: Date.now() };
  try {
    const { error } = await (await createClient()).from("profiles").update({ full_name: v.value.fullName, whatsapp: v.value.whatsapp }).eq("id", user.id);
    if (error) { log.warn("profile_update_failed", { code: error.code }); return { error: "failed", at: Date.now() }; }
    return { ok: true, at: Date.now() };
  } catch (e) {
    log.error("profile_update_exception", { err: e });
    return { error: "failed", at: Date.now() };
  }
}
