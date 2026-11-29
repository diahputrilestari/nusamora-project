/**
 * Validasi URL dari data tak tepercaya (isi undangan dari editor). Tanpa dependensi agar bisa diuji `node --test`.
 * Aturan foto sama dengan Security Batch A (A3): `media_url_ok` di database dan `photoUrl` di renderer lama.
 */
export const text = (v: unknown, max = 300): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Tautan https (peta, dsb.): menolak javascript:, data:, http:, kredensial di URL. */
export function httpsUrl(v: unknown): string {
  const s = text(v, 500);
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" || u.username || u.password) return "";
    return u.toString();
  } catch {
    return "";
  }
}

/**
 * Foto undangan: hanya path relatif situs sendiri atau Storage Supabase proyek ini (HTTPS, host sama, tanpa
 * kredensial/port, path /storage/v1/object/). Host lain diabaikan agar isi undangan tidak memicu permintaan ke luar.
 */
export function mediaUrl(v: unknown, supabaseUrl: string | undefined): string {
  const s = text(v, 600);
  if (!s) return "";
  if (/^\/(?!\/)/.test(s)) return /(^|\/)\.\.(\/|$)|[\\#]/.test(s) ? "" : s;
  if (!supabaseUrl) return "";
  try {
    const x = new URL(s), b = new URL(supabaseUrl);
    if (x.protocol !== "https:" || x.username || x.password || x.port || x.host !== b.host) return "";
    if (!x.pathname.startsWith("/storage/v1/object/")) return "";
    return x.href;
  } catch {
    return "";
  }
}
