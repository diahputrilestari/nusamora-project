import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getAdminContext, getCurrentUser } from "@/lib/auth/session";
import { notFoundDocument } from "@/features/not-found/design";

/**
 * Panel admin = panel admin vanilla yang sudah selesai dan teruji (assets/admin*.js, RPC admin_* dengan izin + MFA
 * aal2 ditegakkan DATABASE). Dicapai lewat middleware: /staff -> admin.html; /staff/keamanan -> MFA (hanya bila ada cookie sesi).
 * Server memeriksa lebih dulu: tanpa sesi sah atau bukan admin -> 404 (keberadaan panel tidak dikonfirmasi, HTML admin
 * tidak terkirim). Sesi dibagi dengan aplikasi Next lewat adaptor cookie di /assets/config.js (NM_CONFIG.AUTH_STORAGE).
 */

// 404 sama persis dengan alamat tak dikenal lain (features/not-found/design.ts) agar panel tak bisa dibedakan.
const NOT_FOUND = notFoundDocument();
const headers = (ct: string) => ({ "Content-Type": ct, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" });

/** Editor 3D lanjutan (Signature/Luxe): cukup login; kepemilikan undangan ditegakkan RLS + RPC save_invitation. */
export async function serveLegacyEditor(search: string) {
  if (!(await getCurrentUser())) return new Response(null, { status: 307, headers: { Location: `/login?next=${encodeURIComponent(`/editor-3d${search}`)}`, "Cache-Control": "no-store" } });
  try {
    return new Response(readFileSync(join(process.cwd(), "legacy-pages", "editor.html"), "utf8"), { status: 200, headers: headers("text/html; charset=utf-8") });
  } catch {
    return new Response("Editor belum terpasang pada build ini.", { status: 503, headers: headers("text/plain; charset=utf-8") });
  }
}

export async function serveLegacyAdmin(page: "admin.html" | "admin-keamanan.html") {
  // Tanpa sesi sah: 404, bukan arahan ke login (arahan akan membocorkan alamat panel). Admin masuk lewat /masuk?next=/staff.
  if (!(await getCurrentUser())) return new Response(NOT_FOUND, { status: 404, headers: headers("text/html; charset=utf-8") });
  // Halaman MFA juga boleh dibuka admin yang belum aal2 (mfaNeeded); izin data tetap 0 sampai MFA lulus (DB).
  if (!(await getAdminContext())) return new Response(NOT_FOUND, { status: 404, headers: headers("text/html; charset=utf-8") });
  try {
    return new Response(readFileSync(join(process.cwd(), "legacy-pages", page), "utf8"), { status: 200, headers: headers("text/html; charset=utf-8") });
  } catch {
    return new Response("Panel admin belum terpasang pada build ini.", { status: 503, headers: headers("text/plain; charset=utf-8") });
  }
}
