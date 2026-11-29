import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getMyInvitation, isUuid } from "@/features/invitations/editor-data";
import { GuestManager } from "@/features/guests/GuestManager";
import { getGuestData } from "@/features/guests/data";
import { requireUser } from "@/lib/auth/session";
import { hrefFor, toLocale } from "@/lib/routing/routes";

export const metadata: Metadata = { robots: { index: false, follow: false } };
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Manajemen tamu (/dashboard/tamu?id=…): login + kepemilikan diperiksa di server; undangan orang lain = 404. */
export default async function GuestsPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const sp = await searchParams;
  const id = sp.id;
  const user = await requireUser(locale, isUuid(id) ? `${hrefFor("/dashboard/guests", locale)}?id=${id}` : hrefFor("/dashboard", locale));
  if (!isUuid(id)) notFound();
  const inv = await getMyInvitation(id, user.id);
  if (!inv) notFound();
  const [t, data] = await Promise.all([getTranslations("guests"), getGuestData(inv.id)]);
  const tab = sp.tab === "rsvp" || sp.tab === "wishes" ? sp.tab : "guests";
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-deep">{t("label")}</p>
          <h1 className="text-3xl font-bold text-royal" data-testid="guests-title">{inv.title}</h1>
        </div>
        <a href={hrefFor("/dashboard", locale)} className="text-sm font-semibold text-deep underline underline-offset-4">{t("back")}</a>
      </div>
      <GuestManager inv={{ id: inv.id, title: inv.title, slug: inv.slug, status: inv.status, packageType: inv.packageType }} data={data} tab={tab} />
    </div>
  );
}
