import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/Card";
import { LoginForm } from "@/features/auth/LoginForm";
import { Link, redirect } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/redirect";
import { hrefFor, toLocale } from "@/lib/routing/routes";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string | string[]; error?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "auth" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function LoginPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const sp = await searchParams;
  const next = safeNextPath(Array.isArray(sp.next) ? sp.next[0] : sp.next, hrefFor("/dashboard", locale));
  if (await getCurrentUser()) redirect({ href: "/dashboard", locale });
  const t = await getTranslations("auth");
  return (
    <section className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-center text-3xl font-bold text-royal">{t("title")}</h1>
      <p className="mt-2 text-center text-muted-purple">{t("subtitle")}</p>
      <Card className="mt-8">
        {sp.error === "callback" ? <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{t("callbackError")}</p> : null}
        <LoginForm next={next} />
        <p className="mt-4 text-center text-sm"><Link href="/forgot-password" className="text-deep underline underline-offset-4">{t("forgot")}</Link></p>
      </Card>
      <p className="mt-6 text-center text-sm"><Link href="/register" className="font-semibold text-deep underline underline-offset-4">{(await getTranslations("auth2"))("noAccount")}</Link></p>
    </section>
  );
}
