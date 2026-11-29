/**
 * Membersihkan tujuan redirect setelah login (`?next=`). Hanya path relatif di situs sendiri yang diterima, sehingga
 * parameter ini tidak bisa dipakai untuk open redirect (`//evil.com`, `/\evil.com`, `https://...`, `javascript:`).
 */
const MAX = 512;
const FALLBACK = "/";

export function safeNextPath(input: unknown, fallback: string = FALLBACK): string {
  if (typeof input !== "string") return fallback;
  let v = input.trim();
  if (!v || v.length > MAX) return fallback;
  // Satu kali decode: menangkap %2F%2Fevil.com dan sejenisnya. Gagal decode = tolak.
  try { v = decodeURIComponent(v); } catch { return fallback; }
  if (!v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(v)) return fallback;
  if (/^\/api(\/|$)/i.test(v)) return fallback;
  // Parse terhadap origin tiruan: bila host berubah, berarti input bukan path relatif.
  let u: URL;
  try { u = new URL(v, "https://nusamora.invalid"); } catch { return fallback; }
  if (u.origin !== "https://nusamora.invalid") return fallback;
  return u.pathname + u.search;
}
