import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/log/logger";
import { text } from "@/lib/security/url";

const log = createLogger("guests");
export type RsvpStatus = "hadir" | "tidak_hadir" | "ragu";
export type Guest = { id: string; name: string; phone: string | null; token: string; sentAt: string | null; openedAt: string | null; openCount: number; rsvp: { status: RsvpStatus; pax: number } | null };
export type RsvpRow = { name: string; status: RsvpStatus; pax: number; message: string; updatedAt: string; source: "link" | "public" };
export type WishRow = { id: string; name: string; message: string; visible: boolean; createdAt: string; source: "link" | "public" };
export type Stats = { total: number; sent: number; opened: number; rsvp: number; hadir: number; tidak: number; ragu: number; paxHadir: number; wishes: number };
export type GuestData = { stats: Stats; guests: Guest[]; rsvps: RsvpRow[]; wishes: WishRow[]; error: boolean };

const st = (v: unknown): RsvpStatus => (v === "tidak_hadir" || v === "tidak" ? "tidak_hadir" : v === "ragu" ? "ragu" : "hadir");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const iso = (v: unknown) => (typeof v === "string" ? v : "");
const rows = (r: { data: unknown; error: unknown }) => (!r.error && Array.isArray(r.data) ? (r.data as Record<string, unknown>[]) : []);

/**
 * Data tamu satu undangan (pemanggil sudah memastikan kepemilikan). Dua sumber digabung seperti dashboard vanilla:
 * tamu bertautan pribadi (invitation_guests/invitation_rsvps/guestbook_entries) dan kiriman publik mesin undangan
 * (rsvps/wishes lewat guest-submit). Semua dibaca dengan sesi pengguna (RLS).
 */
export async function getGuestData(invId: string): Promise<GuestData> {
  try {
    const sb = await createClient();
    const [stats, guests, linkRsvp, pubRsvp, book, pubWish] = await Promise.all([
      sb.rpc("guest_stats", { p_inv: invId }),
      sb.from("invitation_guests").select("id,name,phone,token,sent_at,opened_at,open_count,invitation_rsvps(status,pax)").eq("invitation_id", invId).order("created_at", { ascending: true }).limit(1000),
      sb.from("invitation_rsvps").select("status,pax,message,updated_at,invitation_guests(name)").eq("invitation_id", invId).order("updated_at", { ascending: false }).limit(1000),
      sb.from("rsvps").select("guest_name,attendance,pax,note,updated_at").eq("invitation_id", invId).order("updated_at", { ascending: false }).limit(3000),
      sb.from("guestbook_entries").select("id,name,message,visible,created_at").eq("invitation_id", invId).order("created_at", { ascending: false }).limit(500),
      sb.from("wishes").select("id,guest_name,message,hidden,created_at").eq("invitation_id", invId).order("created_at", { ascending: false }).limit(500),
    ]);
    if (stats.error || guests.error) log.warn("guest_data_error", { stats: stats.error?.code ?? null, guests: guests.error?.code ?? null });
    const g: Guest[] = rows(guests).map((r) => {
      const rv = Array.isArray(r.invitation_rsvps) ? r.invitation_rsvps[0] : r.invitation_rsvps;
      const rr = rv && typeof rv === "object" ? (rv as Record<string, unknown>) : null;
      return { id: text(r.id, 40), name: text(r.name, 100), phone: text(r.phone, 20) || null, token: text(r.token, 32), sentAt: iso(r.sent_at) || null, openedAt: iso(r.opened_at) || null, openCount: num(r.open_count), rsvp: rr ? { status: st(rr.status), pax: num(rr.pax) } : null };
    });
    const rsvps: RsvpRow[] = [
      ...rows(linkRsvp).map((r) => ({ name: text((r.invitation_guests as Record<string, unknown> | null)?.name, 100) || "-", status: st(r.status), pax: num(r.pax), message: text(r.message, 500), updatedAt: iso(r.updated_at), source: "link" as const })),
      ...rows(pubRsvp).map((r) => ({ name: text(r.guest_name, 100) || "-", status: st(r.attendance), pax: num(r.pax), message: text(r.note, 500), updatedAt: iso(r.updated_at), source: "public" as const })),
    ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const wishes: WishRow[] = [
      ...rows(book).map((r) => ({ id: text(r.id, 40), name: text(r.name, 100), message: text(r.message, 1000), visible: r.visible !== false, createdAt: iso(r.created_at), source: "link" as const })),
      ...rows(pubWish).map((r) => ({ id: text(r.id, 40), name: text(r.guest_name, 100), message: text(r.message, 1000), visible: r.hidden !== true, createdAt: iso(r.created_at), source: "public" as const })),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const s = (stats.data && typeof stats.data === "object" ? stats.data : {}) as Record<string, unknown>;
    const pub = rsvps.filter((r) => r.source === "public");
    const stats2: Stats = {
      total: num(s.total), sent: num(s.terkirim), opened: num(s.dibuka),
      rsvp: num(s.rsvp) + pub.length,
      hadir: num(s.hadir) + pub.filter((r) => r.status === "hadir").length,
      tidak: num(s.tidak_hadir) + pub.filter((r) => r.status === "tidak_hadir").length,
      ragu: num(s.ragu) + pub.filter((r) => r.status === "ragu").length,
      paxHadir: num(s.pax_hadir) + pub.filter((r) => r.status === "hadir").reduce((a, r) => a + r.pax, 0),
      wishes: wishes.filter((w) => w.visible).length,
    };
    return { stats: stats2, guests: g, rsvps, wishes, error: Boolean(stats.error || guests.error) };
  } catch (e) {
    log.error("guest_data_exception", { err: e });
    return { stats: { total: 0, sent: 0, opened: 0, rsvp: 0, hadir: 0, tidak: 0, ragu: 0, paxHadir: 0, wishes: 0 }, guests: [], rsvps: [], wishes: [], error: true };
  }
}
