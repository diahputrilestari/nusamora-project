import type { Metadata } from "next";
import { hrefFor, LOCALES, type InternalRoute, type Locale } from "@/lib/routing/routes";

type StaticRoute = Exclude<InternalRoute, `${string}[${string}`>;

/** canonical + hreflang untuk rute statis (id tanpa awalan, en berawalan). URL absolut dari metadataBase layout. */
export function alternatesFor(route: StaticRoute, locale: Locale): Metadata["alternates"] {
  const languages: Record<string, string> = Object.fromEntries(LOCALES.map((l) => [l, hrefFor(route, l)]));
  languages["x-default"] = hrefFor(route, "id");
  return { canonical: hrefFor(route, locale), languages };
}

/** Path artikel per bahasa: /artikel/<slug> (id), /en/article/<slug> (en). */
export const articlePath = (slug: string, locale: Locale): string => `${hrefFor("/articles", locale)}/${slug}`;
