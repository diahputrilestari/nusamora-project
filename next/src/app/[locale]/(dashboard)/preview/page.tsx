import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getMyInvitation, isUuid } from "@/features/invitations/editor-data";
import { PreviewFrame } from "@/features/invitations/PreviewFrame";
import { requireUser } from "@/lib/auth/session";
import { hrefFor, toLocale } from "@/lib/routing/routes";

export const metadata: Metadata = { robots: { index: false, follow: false } };
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Pratinjau draft (/preview?id=…): login + kepemilikan diperiksa di SERVER (RLS + user_id) sebelum bingkai dirender;
 * undangan orang lain = 404 seragam. Bingkai sendiri juga hanya bisa membaca draft dengan sesi pemilik (RLS).
 */
export default async function PreviewPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const id = (await searchParams).id;
  const user = await requireUser(locale, isUuid(id) ? `${hrefFor("/preview", locale)}?id=${id}` : hrefFor("/dashboard", locale));
  if (!isUuid(id)) notFound();
  const inv = await getMyInvitation(id, user.id);
  if (!inv) notFound();
  const t = await getTranslations("preview");
  const live = inv.status === "aktif" && inv.slug;
  return (
    <div className="grid gap-5" data-testid="preview">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-deep">{t("label")}</p>
          <h1 className="text-2xl font-bold text-royal" data-testid="preview-title">{inv.title}</h1>
          <p className="mt-1 text-sm text-muted-purple">{live ? t("liveNote") : t("draftNote")}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={`${hrefFor("/editor", locale)}?id=${inv.id}`} className="inline-flex rounded-full border border-deep px-5 py-2.5 text-sm font-semibold text-deep">{t("toEditor")}</a>
          {live ? <a href={`/${inv.slug}`} target="_blank" rel="noopener" className="inline-flex rounded-full bg-deep px-5 py-2.5 text-sm font-semibold text-white">{t("openLive")}</a> : null}
        </div>
      </div>
      <PreviewFrame id={inv.id} />
    </div>
  );
}
