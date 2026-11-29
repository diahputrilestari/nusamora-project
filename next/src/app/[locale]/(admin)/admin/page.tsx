import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge, EmptyState } from "@/components/ui/States";
import { requireAdmin } from "@/lib/auth/session";
import { hrefFor, toLocale } from "@/lib/routing/routes";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Kerangka admin (modul dimigrasikan di Fase 5).
 * Penjaga dipanggil LAGI di halaman: Next merender layout dan halaman secara paralel, sehingga redirect dari layout
 * saja masih mengirim payload halaman di badan respons 307. Layout bukan batas keamanan.
 */
export default async function AdminHome({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const ctx = await requireAdmin(locale, hrefFor("/admin", locale));
  const t = await getTranslations("admin");
  return (
    <section data-testid="admin-home">
      <h1 className="text-3xl font-bold text-royal">{t("title")}</h1>
      <p className="mt-2 text-muted-purple">{t("role")}: <Badge>{ctx.role || "-"}</Badge></p>
      <div className="mt-10"><EmptyState title={t("emptyTitle")} description={t("emptyText")} /></div>
    </section>
  );
}
