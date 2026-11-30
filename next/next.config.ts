import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { legacyCsp } from "./src/lib/routing/legacy-static";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/**
 * Hostinger Node.js Web App menjalankan Next.js dalam mode server (standalone), jadi `output: "standalone"`
 * dipakai dan BUKAN static export. Lihat docs/migration/02-hostinger-deployment.md.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  // HSTS hanya di produksi (HTTPS). Mulai konservatif 1 minggu tanpa includeSubDomains/preload; naikkan bertahap.
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=604800" }] : []),
  // CSP dipasang per-request (bernonce) di src/middleware.ts via src/lib/security/csp.ts.
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  // Alamat folder build 3D (/assets-signature/invite/<tema>/) wajib bergaris miring karena path relatifnya;
  // pengalihan garis miring untuk halaman aplikasi dilakukan di middleware.
  skipTrailingSlashRedirect: true,
  async headers() {
    const legacyHeaders = [{ key: process.env.CSP_MODE === "enforce" ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only", value: legacyCsp() }];
    return [
      { source: "/:path*", headers: securityHeaders },
      // Berkas statis vanilla (HTML bingkai pratinjau, build 3D, live) tidak melewati middleware; beri CSP-nya sendiri.
      { source: "/assets/:path*", headers: legacyHeaders },
      { source: "/assets-signature/:path*", headers: legacyHeaders },
      { source: "/live/:path*", headers: legacyHeaders },
    ];
  },
  // Situs lama: /<halaman>.html -> /<halaman> (setara .htaccess). Path bertitik tidak melewati middleware.
  async redirects() {
    return [{ source: "/:page(index|masuk|daftar|akun|buat|editor|pembayaran|paket|template|preview|lupa-password|atur-password|syarat-ketentuan|kebijakan-privasi|cari-teman|konten|portofolio|undangan|admin|admin-keamanan).html", destination: "/:page", permanent: false }];
  },
  /**
   * Redirect URL lama (/paket -> /id/pricing, dst.) SENGAJA belum diaktifkan: ditambahkan per tahap, tepat saat halaman
   * penggantinya ada, agar tidak ada URL yang mengarah ke 404. Daftar pemetaan: docs/migration/01-audit-dan-rencana.md.
   */
};

export default withNextIntl(nextConfig);
