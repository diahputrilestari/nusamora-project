import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { logoutAction } from "@/features/auth/actions";
import { requireUser } from "@/lib/auth/session";
import { hrefFor, toLocale } from "@/lib/routing/routes";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Kerangka dashboard pelanggan (fitur dimigrasikan di Fase 3). Data pribadi tidak pernah dirender statis.
 * Penjaga dipanggil di halaman (bukan hanya layout): layout dan halaman dirender paralel oleh Next.
 */
export default async function DashboardPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const user = await requireUser(locale, hrefFor("/dashboard", locale));
  const t = await getTranslations("dashboard");
  return (
    <section data-testid="dashboard">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-royal">{t("title")}</h1>
        <form action={logoutAction}>
          <input type="hidden" name="locale" value={locale} />
          <Button type="submit" variant="outline" size="sm">{t("logout")}</Button>
        </form>
      </div>
      <p className="mt-2 text-muted-purple">{t("signedIn", { id: user.id.slice(0, 8) })}</p>
      <div className="mt-10"><EmptyState title={t("emptyTitle")} description={t("emptyText")} /></div>
    </section>
  );
}
