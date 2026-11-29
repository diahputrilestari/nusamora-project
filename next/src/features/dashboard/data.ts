import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/log/logger";
import { text } from "@/lib/security/url";

const log = createLogger("dashboard");

export type MyInvitation = { id: string; title: string; slug: string; status: string; eventDate: string | null; guestCount: number; packageType: string };
export type MyInvoice = { number: string; description: string; amount: number; status: string; createdAt: string };

/**
 * Data dashboard pelanggan dengan sesi pengguna (cookie). RLS "baca milik sendiri" (auth.uid() = user_id) membatasi
 * baris; filter user_id eksplisit ditambahkan sebagai lapisan kedua (tenant isolation tidak bergantung pada satu lapisan).
 */
export async function getMyDashboard(userId: string): Promise<{ invitations: MyInvitation[]; invoices: MyInvoice[]; pendingOrders: Record<string, string>; error: boolean }> {
  try {
    const sb = await createClient();
    const [inv, bills, pays] = await Promise.all([
      sb.from("invitations").select("id,title,slug,status,event_date,guest_count,package_type").eq("user_id", userId).order("created_at", { ascending: false }).limit(200),
      sb.from("invoices").select("number,description,amount,status,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(200),
      sb.from("payments").select("order_id,invitation_id").eq("user_id", userId).eq("status", "pending").limit(50),
    ]);
    if (inv.error) log.warn("my_invitations_error", { code: inv.error.code });
    if (bills.error) log.warn("my_invoices_error", { code: bills.error.code });
    const pendingOrders: Record<string, string> = {};
    for (const r of (pays.data ?? []) as Record<string, unknown>[]) {
      const o = text(r.order_id, 50), i = text(r.invitation_id, 40);
      if (o && i && /^[A-Za-z0-9_-]{6,50}$/.test(o)) pendingOrders[i] = o;
    }
    return {
      pendingOrders,
      error: !!(inv.error || bills.error),
      invitations: (inv.data ?? []).map((r: Record<string, unknown>) => ({
        id: text(r.id, 40), title: text(r.title, 120), slug: text(r.slug, 60), status: text(r.status, 20),
        eventDate: typeof r.event_date === "string" ? r.event_date : null, guestCount: typeof r.guest_count === "number" ? r.guest_count : 0, packageType: text(r.package_type, 20),
      })),
      invoices: (bills.data ?? []).map((r: Record<string, unknown>) => ({
        number: text(r.number, 40), description: text(r.description, 200), amount: typeof r.amount === "number" ? r.amount : 0, status: text(r.status, 20), createdAt: text(r.created_at, 40),
      })),
    };
  } catch (e) {
    log.error("dashboard_exception", { err: e });
    return { invitations: [], invoices: [], pendingOrders: {}, error: true };
  }
}
