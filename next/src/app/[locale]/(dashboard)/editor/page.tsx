import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/Card";
import { Editor } from "@/features/invitations/Editor";
import { getMyInvitation, getTemplateCaps, isUuid } from "@/features/invitations/editor-data";
import { getPlans } from "@/features/marketing/data";
import { getPendingOrder } from "@/features/invitations/payment-data";
import { requireUser } from "@/lib/auth/session";
import { fullContent } from "@/lib/invitations/content";
import { hrefFor, toLocale } from "@/lib/routing/routes";

export const metadata: Metadata = { robots: { index: false, follow: false } };

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Editor undangan: login + kepemilikan diperiksa di server (RLS + user_id); undangan orang lain = 404 seragam. */
export default async function EditorPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const id = (await searchParams).id;
  const user = await requireUser(locale, isUuid(id) ? `${hrefFor("/editor", locale)}?id=${id}` : hrefFor("/dashboard", locale));
  if (!isUuid(id)) notFound();
  const inv = await getMyInvitation(id, user.id);
  if (!inv) notFound();
  const t = await getTranslations("editor");
  if (!inv.packageType) {
    return (
      <Card className="mx-auto max-w-xl text-center" data-testid="editor-legacy">
        <h1 className="text-2xl font-bold text-royal">{t("legacy.title")}</h1>
        <p className="mt-2 text-muted-purple">{t("legacy.body")}</p>
        <a href={hrefFor("/pricing", locale)} className="mt-6 inline-flex rounded-full bg-deep px-5 py-2.5 text-sm font-semibold text-white">{t("legacy.cta")}</a>
      </Card>
    );
  }
  const [tpl, plans, order] = await Promise.all([getTemplateCaps(inv.templateId), getPlans(), inv.status === "menunggu_pembayaran" ? getPendingOrder(inv.id, user.id) : null]);
  const caps = tpl?.caps ?? { palettes: [], fonts: [] };
  const plan = plans.find((p) => p.id === inv.packageType);
  let siteHost = "nusamora.com";
  try { siteHost = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://nusamora.com").host; } catch { /* default */ }
  return (
    <Editor
      inv={{ id: inv.id, title: inv.title, category: inv.category, slug: inv.slug, status: inv.status, moderation: inv.moderation }}
      pkg={inv.packageType} initial={fullContent(inv.packageType, caps, inv.content)} initialDate={inv.eventDate} caps={caps}
      userId={user.id} galleryMax={Math.min(40, plan?.galleryLimit ?? 12)} uploadMaxMb={plan?.uploadMaxMb ?? 3}
      templateName={tpl?.name ?? inv.templateId} siteHost={siteHost} paymentHref={order ? `${hrefFor("/payment", locale)}?order_id=${order}` : hrefFor("/dashboard", locale)}
      previewHref={`${hrefFor("/preview", locale)}?id=${inv.id}`}
    />
  );
}
