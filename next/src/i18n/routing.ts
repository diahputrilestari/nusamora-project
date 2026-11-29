import { defineRouting } from "next-intl/routing";
import { DEFAULT_LOCALE, LOCALES, PATHNAMES } from "@/lib/routing/routes";

/**
 * Bahasa Indonesia tanpa awalan URL (`/`, `/masuk`, `/<slug>`), bahasa lain berawalan (`/en/...`).
 * localeDetection mati: URL adalah sumber kebenaran, tidak ada redirect berdasarkan Accept-Language/cookie,
 * sehingga URL lama dan URL yang dibagikan ke tamu selalu membuka bahasa yang sama. Lihat lib/routing/routes.ts.
 */
export const routing = defineRouting({
  locales: [...LOCALES],
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: "as-needed",
  localeDetection: false,
  pathnames: { ...PATHNAMES, "/[slug]": "/[slug]" },
});
