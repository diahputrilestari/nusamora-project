import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/States";
import { logoutAction } from "@/features/auth/actions";
import { getMyDashboard } from "@/features/dashboard/data";
import { formatPrice } from "@/features/marketing/data";
import { requireUser } from "@/lib/auth/session";
import { hrefFor, toLocale } from "@/lib/routing/routes";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Dashboard pelanggan: undangan dan riwayat transaksi milik pengguna (RLS + filter user_id).
 * Penjaga dipanggil di halaman (bukan hanya layout): layout dan halaman dirender paralel oleh Next.
 */
export default async function DashboardPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const user = await requireUser(locale, hrefFor("/dashboard", locale));
  const [t, td, data] = await Promise.all([getTranslations("dashboard"), getTranslations("dashboardData"), getMyDashboard(user.id)]);
  const fmtDate = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" });
  const d = (s: string | null) => (s && !Number.isNaN(Date.parse(s)) ? fmtDate.format(new Date(s)) : "-");
  return (
    <section data-testid="dashboard" className="grid gap-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-royal">{t("title")}</h1>
        <form action={logoutAction}>
          <input type="hidden" name="locale" value={locale} />
          <Button type="submit" variant="outline" size="sm">{t("logout")}</Button>
        </form>
      </div>
      <div className="flex flex-wrap gap-3">
        <a href={hrefFor("/templates", locale)} className="inline-flex rounded-full bg-deep px-5 py-2.5 text-sm font-semibold text-white hover:bg-royal" data-testid="new-invitation">{td("newInvitation")}</a>
        <a href={hrefFor("/dashboard/account", locale)} className="inline-flex rounded-full border border-deep px-5 py-2.5 text-sm font-semibold text-deep" data-testid="account-link">{td("account")}</a>
      </div>
      {data.error ? <Alert tone="warning">{t("emptyText")}</Alert> : null}
      <Card>
        <h2 className="text-xl font-bold text-royal">{td("invitations")}</h2>
        {data.invitations.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm" data-testid="my-invitations">
              <thead className="text-muted-purple"><tr><th className="py-2">{td("colTitle")}</th><th>{td("colStatus")}</th><th>{td("colDate")}</th><th>{td("colGuests")}</th><th /></tr></thead>
              <tbody>
                {data.invitations.map((i) => (
                  <tr key={i.id} className="border-t border-pale">
                    <td className="py-2 font-medium text-midnight">{i.title}</td><td><Badge>{i.status}</Badge></td><td>{d(i.eventDate)}</td><td>{i.guestCount}</td>
                    <td className="space-x-3 whitespace-nowrap">
                      {i.slug && i.status === "aktif" ? <a href={`/${i.slug}`} className="text-deep underline underline-offset-4" target="_blank" rel="noopener">{td("open")}</a> : null}
                      {["draft", "aktif", "menunggu_pembayaran"].includes(i.status) ? <a href={`${hrefFor("/editor", locale)}?id=${i.id}`} className="text-deep underline underline-offset-4">{td("edit")}</a> : null}
                      {["draft", "aktif", "menunggu_pembayaran"].includes(i.status) ? <a href={`${hrefFor("/preview", locale)}?id=${i.id}`} className="text-deep underline underline-offset-4">{td("preview")}</a> : null}
                      <a href={`${hrefFor("/dashboard/guests", locale)}?id=${i.id}`} className="text-deep underline underline-offset-4" data-testid="guests-link">{td("guests")}</a>
                      {data.pendingOrders[i.id] ? <a href={`${hrefFor("/payment", locale)}?order_id=${data.pendingOrders[i.id]}`} className="font-semibold text-deep underline underline-offset-4">{td("pay")}</a> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="mt-3 text-muted-purple">{td("noInvitations")}</p>}
      </Card>
      <Card>
        <h2 className="text-xl font-bold text-royal">{td("transactions")}</h2>
        {data.invoices.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm" data-testid="my-invoices">
              <thead className="text-muted-purple"><tr><th className="py-2">{td("colNumber")}</th><th>{td("colDesc")}</th><th>{td("colAmount")}</th><th>{td("colStatus")}</th><th>{td("colCreated")}</th></tr></thead>
              <tbody>
                {data.invoices.map((b) => (
                  <tr key={b.number} className="border-t border-pale">
                    <td className="py-2 font-mono text-xs">{b.number}</td><td>{b.description}</td><td>{formatPrice(b.amount, locale)}</td><td><Badge>{b.status}</Badge></td><td>{d(b.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="mt-3 text-muted-purple">{td("noTransactions")}</p>}
      </Card>
    </section>
  );
}
