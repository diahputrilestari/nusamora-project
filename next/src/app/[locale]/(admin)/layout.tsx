import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/Alert";
import { requireAdmin } from "@/lib/auth/session";
import { hrefFor, toLocale } from "@/lib/routing/routes";

/**
 * Grup (admin): wajib login + admin aktif (RPC my_admin). Bukan admin -> 404. Bila MFA diwajibkan dan sesi belum
 * aal2, isi admin TIDAK dirender (izin dari DB juga kosong); pengguna diarahkan menyelesaikan MFA.
 */
export default async function AdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale);
  const ctx = await requireAdmin(locale, (await headers()).get("x-return-to") ?? hrefFor("/admin", locale));
  const t = await getTranslations("admin");
  if (ctx.mfaNeeded) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16" data-testid="admin-mfa-required">
        <Alert tone="warning" title={t("mfaTitle")}>{t("mfaText")}</Alert>
      </div>
    );
  }
  return <div className="mx-auto max-w-6xl px-4 py-10">{children}</div>;
}
