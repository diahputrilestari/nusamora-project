/**
 * Lingkungan aplikasi dan pemisahan staging/production (tanpa dependensi; diuji `node --test`).
 *
 * APP_ENV menentukan perilaku, bukan NODE_ENV (build staging tetap NODE_ENV=production).
 * Pengaman: di luar production, bila SUPABASE_PRODUCTION_REF diisi dan URL Supabase menunjuk ref tersebut,
 * aplikasi menolak membuat klien Supabase (gagal-tutup) sehingga staging tidak bisa tidak sengaja memutasi production.
 */
export type AppEnv = "development" | "staging" | "production";

export function appEnv(v: string | undefined = process.env.APP_ENV): AppEnv {
  return v === "production" || v === "staging" ? v : "development";
}

/** Mengambil ref project dari URL Supabase (https://<ref>.supabase.co). URL lain (lokal/self-host) -> null. */
export function supabaseRef(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const h = new URL(url).hostname;
    const m = /^([a-z0-9]{16,32})\.supabase\.(co|in)$/.exec(h);
    return m ? m[1]! : null;
  } catch {
    return null;
  }
}

export type SeparationResult = { ok: true } | { ok: false; reason: "staging_uses_production" | "production_ref_missing" };

export function checkSupabaseSeparation(input: { env: AppEnv; url: string | undefined; productionRef: string | undefined }): SeparationResult {
  const prod = (input.productionRef || "").trim().toLowerCase();
  if (input.env === "production") return { ok: true };
  if (!prod) return input.env === "staging" ? { ok: false, reason: "production_ref_missing" } : { ok: true };
  return supabaseRef(input.url) === prod ? { ok: false, reason: "staging_uses_production" } : { ok: true };
}
