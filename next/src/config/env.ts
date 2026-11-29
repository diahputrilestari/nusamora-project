import { appEnv, checkSupabaseSeparation } from "@/lib/config/environment";

/**
 * Konfigurasi publik Supabase (aman untuk browser; data dilindungi RLS). Gagal cepat dengan pesan jelas bila belum
 * diisi, dan gagal-tutup bila staging/development menunjuk ke project production (lihat lib/config/environment.ts).
 * Tidak ada service_role key di aplikasi Next.js: operasi istimewa tetap di Supabase Edge Functions.
 */
export function publicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY belum diisi (lihat .env.example).");
  }
  const sep = checkSupabaseSeparation({ env: appEnv(), url, productionRef: process.env.SUPABASE_PRODUCTION_REF });
  if (!sep.ok) throw new Error(`Konfigurasi Supabase ditolak: ${sep.reason} (APP_ENV=${appEnv()}). Lihat docs/migration/04-foundation.md.`);
  return { url, anonKey };
}
