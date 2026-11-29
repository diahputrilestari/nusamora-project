import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site";

/** Halaman privat & sistem tidak dirayapi; undangan pribadi sendiri memakai meta noindex. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/dashboard", "/en/dashboard", "/admin", "/en/admin", "/login", "/en/login", "/register", "/en/register", "/lupa-password", "/en/forgot-password", "/atur-password", "/en/reset-password", "/buat", "/en/create", "/editor", "/en/editor", "/preview", "/en/preview", "/pembayaran", "/en/payment"] }],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
