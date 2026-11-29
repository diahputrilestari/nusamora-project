import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Alert } from "@/components/ui/Alert";
import { Card } from "@/components/ui/Card";
import { PaymentActions } from "@/features/invitations/PaymentActions";
import { ORDER_RE, getMyPayment } from "@/features/invitations/payment-data";
import { formatPrice } from "@/features/marketing/data";
import { requireUser } from "@/lib/auth/session";
import { hrefFor, toLocale } from "@/lib/routing/routes";

export const metadata: Metadata = { robots: { index: false, follow: false } };
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Halaman hasil pembayaran (tujuan "finish" Midtrans: /pembayaran?order_id=…). Status SELALU dari database
 * (my_payment), bukan dari parameter transaction_status di URL yang bisa diubah siapa pun.
 */
export default async function PaymentPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const order = (await searchParams).order_id;
  const ok = typeof order === "string" && ORDER_RE.test(order);
  await requireUser(locale, ok ? `${hrefFor("/payment", locale)}?order_id=${order}` : hrefFor("/dashboard", locale));
  if (!ok) notFound();
  const p = await getMyPayment(order);
  if (!p) notFound();
  const t = await getTranslations("payment");
  const fmt = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" });
  const d = (s: string | null) => (s && !Number.isNaN(Date.parse(s)) ? fmt.format(new Date(s)) : "-");
  const tone = p.status === "paid" ? "success" : p.status === "pending" ? "warning" : "error";
  return (
    <Card className="mx-auto grid max-w-xl gap-5" data-testid="payment">
      <h1 className="text-2xl font-bold text-royal">{t("title")}</h1>
      <div data-testid="payment-status" data-status={p.status}><Alert tone={tone} title={t(`status.${p.status}`)}>{t(`statusBody.${p.status}`)}</Alert></div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-muted-purple">{t("order")}</dt><dd className="font-mono">{p.orderId}</dd>
        <dt className="text-muted-purple">{t("plan")}</dt><dd>{p.planName}{p.durationDays ? ` · ${t("days", { n: p.durationDays })}` : ""}</dd>
        <dt className="text-muted-purple">{t("amount")}</dt><dd className="font-semibold">{formatPrice(p.amount, locale)}</dd>
        <dt className="text-muted-purple">{t("invitation")}</dt><dd>{p.invitation.title} <span className="text-muted-purple">({p.invitation.slug})</span></dd>
        {p.invoiceNumber ? <><dt className="text-muted-purple">{t("invoice")}</dt><dd className="font-mono">{p.invoiceNumber}</dd></> : null}
        {p.paidAt ? <><dt className="text-muted-purple">{t("paidAt")}</dt><dd>{d(p.paidAt)}</dd></> : null}
        {p.status === "paid" && p.invitation.expiresAt ? <><dt className="text-muted-purple">{t("activeUntil")}</dt><dd>{d(p.invitation.expiresAt)}</dd></> : null}
      </dl>
      {p.status === "pending" ? <PaymentActions order={p.orderId} payUrl={p.payUrl} /> : null}
      <div className="flex flex-wrap gap-3">
        {p.status === "paid" && p.invitation.slug ? <a href={`/${p.invitation.slug}`} target="_blank" rel="noopener" className="inline-flex rounded-full bg-deep px-5 py-2.5 text-sm font-semibold text-white">{t("open")}</a> : null}
        <a href={hrefFor("/dashboard", locale)} className="inline-flex rounded-full border border-deep px-5 py-2.5 text-sm font-semibold text-deep">{t("toDashboard")}</a>
        {p.invitation.id && p.status !== "paid" ? <a href={`${hrefFor("/editor", locale)}?id=${p.invitation.id}`} className="inline-flex rounded-full border border-deep px-5 py-2.5 text-sm font-semibold text-deep">{t("toEditor")}</a> : null}
      </div>
    </Card>
  );
}
