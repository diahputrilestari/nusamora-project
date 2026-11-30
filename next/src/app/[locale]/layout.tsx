import type { Metadata } from "next";
import { Playfair_Display, Plus_Jakarta_Sans, DM_Sans } from "next/font/google";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { siteUrl } from "@/config/site";
import { Header } from "@/components/layout/Header";
import "../globals.css";

const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", display: "swap" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
const dmsans = DM_Sans({ subsets: ["latin"], variable: "--font-dmsans", display: "swap" });

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return {
    metadataBase: new URL(siteUrl),
    title: { default: t("title"), template: `%s | NusaMora` },
    description: t("description"),
    alternates: { canonical: locale === "id" ? "/" : `/${locale}`, languages: { id: "/", en: "/en", "x-default": "/" } },
    // Gambar pratinjau tautan bersama situs vanilla (ops/brand/build-og-image.py): publik, HTTPS, 1200x630, JPEG < 300 KB.
    openGraph: { title: t("title"), description: t("description"), locale: locale === "id" ? "id_ID" : "en_US", type: "website", siteName: "NusaMora",
      images: [{ url: "/assets/og/nusamora-og-1200x630.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "Logo NusaMora — Undangan Digital Interaktif" }] },
    twitter: { card: "summary_large_image", title: t("title"), description: t("description"), images: ["/assets/og/nusamora-og-1200x630.jpg"] },
  };
}

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Membaca header permintaan membuat rute dirender dinamis per-permintaan. Ini WAJIB agar Next menyisipkan
  // nonce CSP (dari middleware) ke tag <script>; halaman yang dirender statis saat build tidak bisa bernonce.
  await headers();
  return (
    <html lang={locale} className={`${playfair.variable} ${jakarta.variable} ${dmsans.variable}`}>
      <body>
        <NextIntlClientProvider>
          <Header />
          <main id="main">{children}</main>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
