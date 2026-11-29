/** Validasi form Auth (dipakai di klien; Supabase Auth tetap memvalidasi ulang). */
export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
/** Panjang minimum sandi baru. Pengganti cek sandi bocor (plan Free); samakan dengan setelan dashboard Supabase. */
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export type RegisterInput = { name: string; email: string; password: string; whatsapp: string; plan: string; terms: boolean };
export type RegisterError = "input" | "password" | "whatsapp" | "terms";

export const normEmail = (v: string): string => v.trim().toLowerCase();

export function validateLogin(email: string, password: string): "input" | null {
  return EMAIL_RE.test(normEmail(email)) && password.length > 0 && password.length <= PASSWORD_MAX ? null : "input";
}

export function validateNewPassword(password: string, confirm?: string): "password" | "mismatch" | null {
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX || !/\S/.test(password)) return "password";
  if (confirm !== undefined && confirm !== password) return "mismatch";
  return null;
}

export function validateRegister(i: RegisterInput): { ok: true; value: RegisterInput } | { ok: false; error: RegisterError } {
  const name = i.name.trim().replace(/\s+/g, " "), email = normEmail(i.email), whatsapp = i.whatsapp.replace(/[\s-]/g, "");
  if (name.length < 2 || name.length > 80 || !EMAIL_RE.test(email)) return { ok: false, error: "input" };
  if (validateNewPassword(i.password)) return { ok: false, error: "password" };
  if (whatsapp && !/^\+?[0-9]{8,15}$/.test(whatsapp)) return { ok: false, error: "whatsapp" };
  if (!i.terms) return { ok: false, error: "terms" };
  return { ok: true, value: { ...i, name, email, whatsapp } };
}

export type AuthErrorKind = "invalid" | "rate_limited" | "captcha" | "unavailable" | "input" | "weak_password" | "same_password";
/** Peta galat Supabase Auth -> pesan generik. Tidak membedakan "email tidak ada" vs "sandi salah". */
export function mapAuthError(e: { status?: number; code?: string; message?: string } | null | undefined): AuthErrorKind | null {
  if (!e) return null;
  const code = e.code ?? "", msg = (e.message ?? "").toLowerCase();
  if (e.status === 429 || code === "over_request_rate_limit" || code === "over_email_send_rate_limit") return "rate_limited";
  if (code === "captcha_failed" || msg.includes("captcha")) return "captcha";
  if (code === "weak_password") return "weak_password";
  if (code === "same_password") return "same_password";
  if (e.status && e.status >= 500) return "unavailable";
  if (code === "validation_failed" || code === "email_address_invalid") return "input";
  return "invalid";
}
