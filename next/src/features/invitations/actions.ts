"use server";

import { redirect } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/log/logger";
import { checkSlugLocal, isCategory, isPackage } from "@/lib/invitations/slug";
import { isValidSlug, toLocale } from "@/lib/routing/routes";

const log = createLogger("invitations");

export type SlugCheck = { ok: true } | { ok: false; reason: "format" | "digunakan" | "dicadangkan" | "auth" | "unavailable" };

/**
 * Cek ketersediaan slug (RPC slug_available, hanya untuk pengguna masuk). Server Action = POST dengan
 * pemeriksaan Origin bawaan Next; hasil hanya ok/alasan, tidak membocorkan pemilik undangan lain.
 */
export async function checkSlugAction(raw: unknown): Promise<SlugCheck> {
  const slug = typeof raw === "string" ? raw : "";
  const local = checkSlugLocal(slug);
  if (local.state !== "ok") return { ok: false, reason: local.state === "bad" && local.code === "reserved" ? "dicadangkan" : "format" };
  if (!(await getCurrentUser())) return { ok: false, reason: "auth" };
  try {
    const { data, error } = await (await createClient()).rpc("slug_available", { p_slug: slug });
    if (error || !data || typeof data !== "object") { if (error) log.warn("slug_check_error", { code: error.code }); return { ok: false, reason: "unavailable" }; }
    const r = data as { ok?: unknown; reason?: unknown };
    if (r.ok === true) return { ok: true };
    return { ok: false, reason: r.reason === "digunakan" || r.reason === "dicadangkan" ? r.reason : "format" };
  } catch (e) {
    log.error("slug_check_exception", { err: e });
    return { ok: false, reason: "unavailable" };
  }
}

const KNOWN_ERRORS = ["slug_digunakan", "slug_dicadangkan", "slug_tidak_valid", "kategori_tidak_valid", "kategori_tidak_cocok",
  "template_tidak_valid", "batas_draft", "akun_ditangguhkan"] as const;
export type CreateError = (typeof KNOWN_ERRORS)[number] | "input" | "auth" | "unavailable";
export type CreateState = { error?: CreateError; themeFailed?: boolean } | undefined;

/** Buat draft undangan (RPC create_invitation: validasi paket/template/kategori/slug dan batas draft di DB). */
export async function createInvitationAction(_prev: CreateState, form: FormData): Promise<CreateState> {
  const locale = toLocale(String(form.get("locale") ?? ""));
  const template = String(form.get("template") ?? ""), category = String(form.get("category") ?? "");
  const slug = String(form.get("slug") ?? ""), theme = String(form.get("theme") ?? ""), pkg = String(form.get("paket") ?? "");
  if (!isValidSlug(template) || !isCategory(category) || !isPackage(pkg) || checkSlugLocal(slug).state !== "ok") return { error: "input" };
  if (theme && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(theme)) return { error: "input" };
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  let id: string;
  try {
    const sb = await createClient();
    const { data, error } = await sb.rpc("create_invitation", { p_template: template, p_category: category, p_slug: slug });
    if (error) {
      const m = (KNOWN_ERRORS as readonly string[]).includes(error.message) ? (error.message as CreateError) : null;
      log.info("create_invitation_failed", { code: error.code ?? null, known: m });
      return { error: m ?? (error.code === "28000" ? "auth" : "unavailable") };
    }
    if (typeof data !== "string") return { error: "unavailable" };
    id = data;
    if (theme) {
      const r = await sb.rpc("set_invitation_theme", { p_invitation: id, p_theme: theme });
      if (r.error || !(r.data as { ok?: boolean } | null)?.ok) log.warn("set_theme_failed", { code: r.error?.code ?? null });
    }
  } catch (e) {
    log.error("create_invitation_exception", { err: e });
    return { error: "unavailable" };
  }
  log.info("create_invitation_ok");
  return redirect({ href: { pathname: "/dashboard", query: { dibuat: slug } }, locale });
}
