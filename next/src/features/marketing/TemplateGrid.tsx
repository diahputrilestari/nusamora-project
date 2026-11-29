import { getTranslations } from "next-intl/server";
import { mediaUrl } from "@/lib/security/url";
import { hrefFor, type Locale } from "@/lib/routing/routes";
import type { Template } from "./data";

const PKGS = ["essential", "signature", "luxe"] as const;

/** Kartu template. Gambar hanya dari Storage proyek / path situs sendiri (aturan A3). */
export async function TemplateGrid({ templates, locale }: { templates: Template[]; locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "templates" });
  if (!templates.length) return <p className="text-muted-purple">{t("empty")}</p>;
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="template-grid">
      {templates.map((tpl) => {
        const img = mediaUrl(tpl.thumbnail, process.env.NEXT_PUBLIC_SUPABASE_URL);
        const pkg = (PKGS as readonly string[]).includes(tpl.packageType) ? t(`package.${tpl.packageType as (typeof PKGS)[number]}`) : tpl.packageType;
        return (
          <li key={tpl.slug} className="overflow-hidden rounded-[var(--radius-card)] border border-soft-lilac bg-white">
            {img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img} alt="" loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" referrerPolicy="no-referrer" />
            ) : <div className="aspect-[4/3] w-full bg-pale" aria-hidden />}
            <div className="p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-deep">{pkg}</p>
              <h3 className="mt-1 font-semibold text-midnight">{tpl.name}</h3>
              {tpl.description ? <p className="mt-1 line-clamp-2 text-sm text-muted-purple">{tpl.description}</p> : null}
              {(PKGS as readonly string[]).includes(tpl.packageType) ? (
                <a href={`${hrefFor("/create", locale)}?${new URLSearchParams({ paket: tpl.packageType, template: tpl.slug })}`} className="mt-3 inline-flex text-sm font-semibold text-deep underline underline-offset-4">{t("use")}</a>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
