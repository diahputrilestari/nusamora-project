/**
 * Content-Security-Policy untuk aplikasi Next.js (dibuat per-request dengan nonce).
 * Mode default: "report-only" (tidak memblokir). Ubah ke "enforce" lewat env CSP_MODE setelah laporan bersih.
 * STATUS: belum dibangun/diuji di sandbox (npm diblokir) — verifikasi lewat CI/uji lokal sebelum enforce.
 */
const isDev = process.env.NODE_ENV !== "production";

export type CspMode = "report-only" | "enforce";
export const cspMode = (): CspMode => (process.env.CSP_MODE === "enforce" ? "enforce" : "report-only");
export const cspHeaderName = () => (cspMode() === "enforce" ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only");

export function makeNonce(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  let s = ""; for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
}

export function buildCsp(nonce: string): string {
  const supabase = "https://*.supabase.co wss://*.supabase.co";
  const midtrans = "https://app.midtrans.com https://app.sandbox.midtrans.com";
  const turnstile = "https://challenges.cloudflare.com"; // widget CAPTCHA Auth (skrip, iframe, panggilan)
  const d: Record<string, string> = {
    "default-src": "'self'",
    // nonce + strict-dynamic: skrip Next yang bernonce boleh memuat skrip turunannya; tanpa 'unsafe-inline' untuk skrip.
    "script-src": `'self' 'nonce-${nonce}' 'strict-dynamic' ${midtrans} ${turnstile}${isDev ? " 'unsafe-eval'" : ""}`,
    // Next/Tailwind menyisipkan style inline; style-src dibiarkan 'unsafe-inline' (risiko rendah dibanding skrip).
    // Google Fonts hanya untuk mesin undangan 2D (/<slug>) yang memuat font sesuai tema; aplikasi memakai next/font.
    "style-src": "'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src": "'self' data: https://fonts.gstatic.com",
    "img-src": "'self' data: blob: https:",
    "media-src": "'self' data: blob: https:",
    "connect-src": `'self' ${supabase} https://api.midtrans.com https://api.sandbox.midtrans.com ${turnstile}`,
    // 'self': bingkai pratinjau draft (/assets/invite/frame.html); peta/video: sematan di undangan.
    "frame-src": `'self' ${midtrans} ${turnstile} https://maps.google.com https://www.google.com https://www.youtube-nocookie.com`,
    "frame-ancestors": "'self'",
    "base-uri": "'self'",
    "form-action": "'self'",
    "object-src": "'none'",
    "report-uri": "/api/csp-report",
  };
  return Object.entries(d).map(([k, v]) => `${k} ${v}`).join("; ");
}
