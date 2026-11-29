import { cache } from "react";
import { notFound } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/log/logger";
import type { Locale } from "@/lib/routing/routes";
import { safeNextPath } from "./redirect";

/**
 * Fondasi autentikasi & otorisasi sisi server.
 *  - Identitas SELALU dari `auth.getUser()` (memverifikasi token ke Supabase Auth), bukan `getSession()` (cookie saja).
 *  - Otorisasi admin dari RPC `my_admin()` di database (peran, izin, status MFA dihitung dari JWT aal). Database tetap
 *    penentu akhir lewat RLS dan `has_perm()` di setiap RPC; pemeriksaan di sini mencegah halaman dirender, bukan
 *    satu-satunya lapisan. Komponen klien tidak pernah dipakai sebagai pengaman.
 */
const log = createLogger("auth");

export const getCurrentUser = cache(async (): Promise<User | null> => {
  try {
    const sb = await createClient();
    const { data, error } = await sb.auth.getUser();
    if (error || !data.user) return null;
    return data.user;
  } catch (e) {
    log.warn("get_user_failed", { err: e });
    return null;
  }
});

/** Halaman yang wajib login: pengguna tanpa sesi dialihkan ke halaman masuk dengan tujuan kembali yang aman. */
export async function requireUser(locale: Locale, returnTo: string): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    redirect({ href: { pathname: "/login", query: { next: safeNextPath(returnTo) } }, locale });
    throw new Error("unreachable");
  }
  return user;
}

export type AdminContext = { role: string; perms: string[]; mfaNeeded: boolean };

export const getAdminContext = cache(async (): Promise<AdminContext | null> => {
  try {
    const sb = await createClient();
    const { data, error } = await sb.rpc("my_admin");
    if (error) { log.warn("my_admin_error", { code: error.code }); return null; }
    if (!data || typeof data !== "object") return null;
    const d = data as { role?: unknown; perms?: unknown; mfa?: { needed?: unknown } };
    return {
      role: typeof d.role === "string" ? d.role : "",
      perms: Array.isArray(d.perms) ? d.perms.filter((p): p is string => typeof p === "string") : [],
      mfaNeeded: d.mfa?.needed === true,
    };
  } catch (e) {
    log.warn("my_admin_exception", { err: e });
    return null;
  }
});

/**
 * Halaman admin: wajib login, wajib terdaftar sebagai admin aktif. Bukan admin -> 404 (tidak mengonfirmasi bahwa
 * halaman admin ada). Bila MFA diwajibkan tetapi sesi belum aal2, konteks dikembalikan dengan `mfaNeeded` dan izin
 * kosong (dihitung DB), sehingga layout menampilkan langkah verifikasi dan tidak merender data admin.
 */
export async function requireAdmin(locale: Locale, returnTo: string, perm?: string): Promise<AdminContext> {
  await requireUser(locale, returnTo);
  const ctx = await getAdminContext();
  if (!ctx) notFound();
  if (perm && !ctx.mfaNeeded && !ctx.perms.includes(perm)) notFound();
  return ctx;
}
