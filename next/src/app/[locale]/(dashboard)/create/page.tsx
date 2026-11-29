import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/Card";
import { redirect } from "@/i18n/navigation";
import { CreateForm } from "@/features/invitations/CreateForm";
import { getTemplate, getTemplateThemes } from "@/features/invitations/data";
import { requireUser } from "@/lib/auth/session";
import { isCategory, isPackage } from "@/lib/invitations/slug";
import { hrefFor, isValidSlug, toLocale } from "@/lib/routing/routes";
import { mediaUrl } from "@/lib/security/url";

export const metadata: Metadata = { robots: { index: false, follow: false } };

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined): string => (typeof v === "string" ? v : "");

/** Buat undangan, langkah "kategori & link". Login diperiksa di halaman ini (server), bukan hanya di layout. */
export default async function CreatePage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const sp = await searchParams;
  const pkg = one(sp.paket), tslug = one(sp.template);
  const q = new URLSearchParams({ ...(isPackage(pkg) ? { paket: pkg } : {}), ...(isValidSlug(tslug) ? { template: tslug } : {}) }).toString();
  await requireUser(locale, `${hrefFor("/create", locale)}${q ? `?${q}` : ""}`);
  if (!isPackage(pkg)) return redirect({ href: "/pricing", locale });

  const t = await getTranslations("create");
  const templatesHref = `${hrefFor("/templates", locale)}?paket=${pkg}`;
  const [tpl, themes] = await Promise.all([getTemplate(tslug), getTemplateThemes(tslug)]);
  if (!tpl || tpl.packageType !== pkg || !tpl.categories.length) {
    return (
      <Card className="mx-auto max-w-xl p-8 text-center" data-testid="create-template-missing">
        <h1 className="text-2xl font-bold text-royal">{tpl ? t("mismatch.title") : t("missing.title")}</h1>
        <p className="mt-2 text-muted-purple">{tpl ? t("mismatch.body") : t("missing.body")}</p>
        <a href={templatesHref} className="mt-6 inline-flex rounded-full bg-deep px-5 py-2.5 text-sm font-semibold text-white">{t("chooseTemplate")}</a>
      </Card>
    );
  }
  const kat = one(sp.kategori), tema = one(sp.tema);
  const initialCategory = isCategory(kat) && tpl.categories.includes(kat) ? kat : tpl.categories[0]!;
  const initialTheme = themes.some((x) => x.slug === tema) ? tema : (themes[0]?.slug ?? "");
  let siteHost = "nusamora.com";
  try { siteHost = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://nusamora.com").host; } catch { /* default */ }
  const img = mediaUrl(tpl.thumbnail, process.env.NEXT_PUBLIC_SUPABASE_URL);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
      <Card className="p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-deep">{t("step")}</p>
        <h1 className="mt-1 text-3xl font-bold text-royal">{t("title")}</h1>
        <p className="mt-2 text-muted-purple">{t("lead")}</p>
        <div className="mt-6">
          <CreateForm locale={locale} pkg={pkg} template={{ slug: tpl.slug, name: tpl.name, categories: tpl.categories }} themes={themes}
            initialCategory={initialCategory} initialTheme={initialTheme} siteHost={siteHost} backHref={templatesHref} />
        </div>
      </Card>
      <aside>
        <Card className="overflow-hidden" data-testid="create-summary">
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={img} alt="" className="aspect-[4/3] w-full object-cover" referrerPolicy="no-referrer" />
          ) : null}
          <div className="grid gap-1 p-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-deep">{t(`packages.${pkg}`)}</span>
            <b className="text-midnight">{tpl.name}</b>
            <a href={templatesHref} className="text-sm font-semibold text-deep underline underline-offset-4">{t("changeTemplate")}</a>
          </div>
        </Card>
      </aside>
    </div>
  );
}
