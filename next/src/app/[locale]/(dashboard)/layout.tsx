import { requireUser } from "@/lib/auth/session";
import { hrefFor, type Locale } from "@/lib/routing/routes";

/** Semua halaman di grup (dashboard) wajib login. Pemeriksaan di server, sebelum halaman dirender. */
export default async function DashboardLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  await requireUser(locale, hrefFor("/dashboard", locale));
  return <div className="mx-auto max-w-6xl px-4 py-10">{children}</div>;
}
