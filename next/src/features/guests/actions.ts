"use server";

import { getCurrentUser } from "@/lib/auth/session";
import { validateGuest } from "@/lib/account/validate";
import { isUuid } from "@/features/invitations/editor-data";
import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/log/logger";

const log = createLogger("guests");
const KNOWN = ["nama_tidak_valid", "telepon_tidak_valid", "batas_tamu_tercapai", "terlalu_banyak_permintaan", "tidak_ditemukan", "bukan_pemilik"] as const;
export type GuestError = (typeof KNOWN)[number] | "name" | "phone" | "input" | "auth" | "failed";
export type GuestResult = { ok: true } | { ok: false; error: GuestError };

/** Semua aksi lewat RPC security definer yang memeriksa kepemilikan (_own_inv) dan batas laju di database. */
async function call(fn: string, args: Record<string, unknown>): Promise<GuestResult> {
  if (!(await getCurrentUser())) return { ok: false, error: "auth" };
  try {
    const { error } = await (await createClient()).rpc(fn, args);
    if (!error) return { ok: true };
    const m = (KNOWN as readonly string[]).find((k) => error.message?.includes(k)) as GuestError | undefined;
    log.info("guest_action_failed", { fn, code: error.code ?? null, known: m ?? null });
    return { ok: false, error: m ?? (error.code === "28000" ? "auth" : "failed") };
  } catch (e) {
    log.error("guest_action_exception", { fn, err: e });
    return { ok: false, error: "failed" };
  }
}

export async function addGuestAction(inv: unknown, name: unknown, phone: unknown): Promise<GuestResult> {
  if (!isUuid(inv) || typeof name !== "string" || typeof phone !== "string") return { ok: false, error: "input" };
  const v = validateGuest(name, phone);
  if (!v.ok) return { ok: false, error: v.error };
  return call("guest_add", { p_inv: inv, p_name: v.value.name, p_phone: v.value.phone });
}
export async function deleteGuestAction(id: unknown): Promise<GuestResult> {
  return isUuid(id) ? call("guest_delete", { p_guest: id }) : { ok: false, error: "input" };
}
export async function markSentAction(id: unknown, sent: unknown): Promise<GuestResult> {
  return isUuid(id) && typeof sent === "boolean" ? call("guest_mark_sent", { p_guest: id, p_sent: sent }) : { ok: false, error: "input" };
}
/** Ucapan: sumber "link" (guestbook_entries) atau "public" (wishes dari mesin undangan). */
export async function setWishVisibleAction(id: unknown, source: unknown, visible: unknown): Promise<GuestResult> {
  if (!isUuid(id) || typeof visible !== "boolean") return { ok: false, error: "input" };
  if (source === "link") return call("wish_set_visible", { p_id: id, p_visible: visible });
  if (source === "public") return call("set_wish_hidden", { p_id: id, p_hidden: !visible });
  return { ok: false, error: "input" };
}
export async function deleteWishAction(id: unknown): Promise<GuestResult> {
  return isUuid(id) ? call("wish_delete", { p_id: id }) : { ok: false, error: "input" };
}
