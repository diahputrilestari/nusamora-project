import { headers } from "next/headers";
import { requireUser } from "@/lib/auth/session";
import { hrefFor, toLocale } from "@/lib/routing/routes";

/** Semua halaman di grup (dashboard) wajib login. Pemeriksaan di server, sebelum halaman dirender. */
export default async function DashboardLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale);
  await requireUser(locale, (await headers()).get("x-return-to") ?? hrefFor("/dashboard", locale));
  return <div className="mx-auto max-w-6xl px-4 py-10">{children}</div>;
}
