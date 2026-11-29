import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/config/env";

/** Klien anon TANPA sesi/cookie untuk data publik (paket, template, artikel). Dilindungi RLS / RPC publik. */
export function createAnonClient() {
  const { url, anonKey } = publicEnv();
  return createSupabaseClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}
