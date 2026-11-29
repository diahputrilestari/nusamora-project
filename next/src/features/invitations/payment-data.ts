import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/log/logger";
import { isPaymentUrl } from "@/lib/payments/redirect";
import { text } from "@/lib/security/url";

const log = createLogger("payment");
export const ORDER_RE = /^[A-Za-z0-9_-]{6,50}$/;
export const PAYMENT_STATUSES = ["pending", "paid", "failed", "cancelled", "expired", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type MyPayment = {
  orderId: string; status: PaymentStatus; amount: number; planName: string; durationDays: number | null; paidAt: string | null;
  expiresAt: string | null; invoiceNumber: string; payUrl: string | null;
  invitation: { id: string; title: string; slug: string; status: string; expiresAt: string | null };
};

/** Status pembayaran milik pengguna (RPC my_payment: hanya pesanan milik auth.uid()). */
export async function getMyPayment(order: string): Promise<MyPayment | null> {
  if (!ORDER_RE.test(order)) return null;
  try {
    const { data, error } = await (await createClient()).rpc("my_payment", { p_order: order });
    if (error) { log.warn("my_payment_error", { code: error.code }); return null; }
    const p = data as Record<string, unknown> | null;
    if (!p || typeof p !== "object" || p.error || p.order_id !== order) return null;
    const i = (p.invitation && typeof p.invitation === "object" ? p.invitation : {}) as Record<string, unknown>;
    const st = (PAYMENT_STATUSES as readonly string[]).includes(String(p.status)) ? (p.status as PaymentStatus) : "pending";
    return {
      orderId: order, status: st, amount: typeof p.amount === "number" ? p.amount : 0, planName: text(p.plan_name, 60),
      durationDays: typeof p.duration_days === "number" ? p.duration_days : null,
      paidAt: typeof p.paid_at === "string" ? p.paid_at : null, expiresAt: typeof p.expires_at === "string" ? p.expires_at : null,
      invoiceNumber: text(p.invoice_number, 40), payUrl: st === "pending" && isPaymentUrl(p.redirect_url) ? p.redirect_url : null,
      invitation: { id: text(i.id, 40), title: text(i.title, 120), slug: text(i.slug, 40), status: text(i.status, 30), expiresAt: typeof i.expires_at === "string" ? i.expires_at : null },
    };
  } catch (e) {
    log.error("my_payment_exception", { err: e });
    return null;
  }
}

/** Order pembayaran yang masih menunggu untuk undangan milik pengguna (untuk tautan "lanjutkan pembayaran"). */
export async function getPendingOrder(invitationId: string, userId: string): Promise<string | null> {
  try {
    const { data } = await (await createClient()).from("payments").select("order_id").eq("invitation_id", invitationId).eq("user_id", userId).eq("status", "pending").limit(1);
    const o = Array.isArray(data) ? text((data[0] as Record<string, unknown> | undefined)?.order_id, 50) : "";
    return ORDER_RE.test(o) ? o : null;
  } catch {
    return null;
  }
}
