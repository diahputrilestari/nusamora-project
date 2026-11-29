import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Card } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Alert";
import type { Locale } from "@/lib/routing/routes";
import { formatPrice, type Plan } from "./data";

export async function PlanCards({ plans, locale }: { plans: Plan[]; locale: Locale }) {
  const t = await getTranslations("pricing");
  if (!plans.length) return <Alert tone="info">{t("empty")}</Alert>;
  return (
    <ul className="grid gap-5 md:grid-cols-3" data-testid="plan-cards">
      {plans.map((p) => (
        <li key={p.id}>
          <Card className="flex h-full flex-col">
            <h3 className="font-display text-2xl text-royal">{p.name}</h3>
            {p.description ? <p className="mt-2 text-sm text-muted-purple">{p.description}</p> : null}
            <p className="mt-5">
              {p.basePrice > p.price ? <span className="mr-2 text-sm text-muted-purple line-through" aria-label={t("original")}>{formatPrice(p.basePrice, locale)}</span> : null}
              <span className="text-3xl font-bold text-deep" data-testid={`price-${p.id}`}>{formatPrice(p.price, locale)}</span>
            </p>
            <p className="text-xs text-muted-purple">{t("perEvent")}{p.discountName ? ` · ${p.discountName}` : ""}</p>
            <ul className="mt-5 grid flex-1 gap-2 text-sm text-midnight">
              {p.durationDays ? <li>✓ {t("days", { count: p.durationDays })}</li> : null}
              {p.galleryLimit ? <li>✓ {t("gallery", { count: p.galleryLimit })}</li> : null}
              {p.allow3d ? <li>✓ {t("has3d")}</li> : null}
              {p.allowLiveGuest ? <li>✓ {t("live")}</li> : null}
              {p.features.map((f) => <li key={f}>✓ {f}</li>)}
            </ul>
            <Link href={{ pathname: "/register", query: { paket: p.id } }} className="mt-6 inline-flex justify-center rounded-full bg-deep px-5 py-2.5 text-sm font-semibold text-white hover:bg-royal">{t("choose", { name: p.name })}</Link>
          </Card>
        </li>
      ))}
    </ul>
  );
}
