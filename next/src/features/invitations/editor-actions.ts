"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/log/logger";
import { isPaymentUrl } from "@/lib/payments/redirect";
import { isUuid } from "./editor-data";

const log = createLogger("editor");

const SAVE_ERRORS = ["tidak_ditemukan", "tidak_dapat_diubah", "konten_tidak_valid", "konten_tidak_sesuai_paket", "opsi_tidak_didukung",
  "foto_tidak_valid", "avatar_tidak_valid"] as const;
export type SaveError = (typeof SAVE_ERRORS)[number] | "input" | "auth" | "network";
export type SaveResult = { ok: true; savedAt: string } | { ok: false; error: SaveError };

/** Simpan draft (RPC save_invitation memvalidasi kepemilikan, status, kunci paket, opsi template, dan URL foto). */
export async function saveInvitationAction(id: unknown, title: unknown, date: unknown, content: unknown): Promise<SaveResult> {
  if (!isUuid(id) || typeof title !== "string" || title.length > 120 || (date !== "" && !(typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)))) return { ok: false, error: "input" };
  if (!content || typeof content !== "object" || Array.isArray(content) || JSON.stringify(content).length > 60_000) return { ok: false, error: "input" };
  if (!(await getCurrentUser())) return { ok: false, error: "auth" };
  try {
    const { data, error } = await (await createClient()).rpc("save_invitation", { p_id: id, p_title: title, p_event_date: date || null, p_content: content });
    if (error) {
      const known = (SAVE_ERRORS as readonly string[]).includes(error.message) ? (error.message as SaveError) : null;
      log.info("save_failed", { code: error.code ?? null, known });
      return { ok: false, error: known ?? (error.code === "28000" ? "auth" : "network") };
    }
    return { ok: true, savedAt: typeof data === "string" ? data : new Date().toISOString() };
  } catch (e) {
    log.error("save_exception", { err: e });
    return { ok: false, error: "network" };
  }
}

export type CheckoutState = { error?: string; message?: string; missing?: string[] } | undefined;

/**
 * Checkout: memanggil Edge Function midtrans-checkout dengan token pengguna. Harga, kelengkapan data, dan
 * pencegahan transaksi ganda diputuskan database (prepare_checkout); klien hanya mengirim id undangan + paket.
 */
export async function checkoutAction(_prev: CheckoutState, form: FormData): Promise<CheckoutState> {
  const id = form.get("invitation"), plan = form.get("plan");
  if (!isUuid(id) || typeof plan !== "string" || !["essential", "signature", "luxe"].includes(plan)) return { error: "input" };
  if (!(await getCurrentUser())) return { error: "auth" };
  let url = "";
  try {
    const sb = await createClient();
    const origin = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://nusamora.com").origin;
    const { data, error } = await sb.functions.invoke("midtrans-checkout", { body: { invitation_id: id, plan_id: plan }, headers: { Origin: origin } });
    if (error) {
      let j: Record<string, unknown> = {};
      try { const ctx = (error as { context?: Response }).context; if (ctx && typeof ctx.json === "function") j = (await ctx.json()) ?? {}; } catch { /* abaikan */ }
      log.info("checkout_failed", { err: typeof j.error === "string" ? j.error : "unknown" });
      return {
        error: typeof j.error === "string" ? j.error.slice(0, 40) : "network",
        missing: Array.isArray(j.missing) ? j.missing.filter((x): x is string => typeof x === "string").slice(0, 20) : undefined,
      };
    }
    const r = data as { redirect_url?: unknown } | null;
    if (!isPaymentUrl(r?.redirect_url)) { log.warn("checkout_bad_redirect"); return { error: "network" }; }
    url = r!.redirect_url;
  } catch (e) {
    log.error("checkout_exception", { err: e });
    return { error: "network" };
  }
  log.info("checkout_ok");
  return redirect(url);
}

export type PaymentActionState = { error?: string; status?: string } | undefined;
const ORDER = /^[A-Za-z0-9_-]{6,64}$/;

/** Minta status terbaru ke Midtrans (Edge Function midtrans-sync memverifikasi ke Midtrans, bukan percaya klien). */
export async function syncPaymentAction(_prev: PaymentActionState, form: FormData): Promise<PaymentActionState> {
  const order = form.get("order");
  if (typeof order !== "string" || !ORDER.test(order)) return { error: "input" };
  if (!(await getCurrentUser())) return { error: "auth" };
  try {
    const { data, error } = await (await createClient()).functions.invoke("midtrans-sync", { body: { order_id: order } });
    if (error) return { error: "network" };
    return { status: typeof (data as { status?: unknown })?.status === "string" ? String((data as { status: string }).status).slice(0, 30) : "pending" };
  } catch {
    return { error: "network" };
  }
}

/** Batalkan pembayaran yang masih menunggu agar undangan bisa diubah lagi. */
export async function cancelPaymentAction(_prev: PaymentActionState, form: FormData): Promise<PaymentActionState> {
  const order = form.get("order");
  if (typeof order !== "string" || !ORDER.test(order)) return { error: "input" };
  if (!(await getCurrentUser())) return { error: "auth" };
  try {
    const { data, error } = await (await createClient()).functions.invoke("midtrans-checkout", { body: { action: "cancel", order_id: order } });
    if (error) return { error: "network" };
    return { status: typeof (data as { status?: unknown })?.status === "string" ? String((data as { status: string }).status).slice(0, 30) : "cancelled" };
  } catch {
    return { error: "network" };
  }
}
