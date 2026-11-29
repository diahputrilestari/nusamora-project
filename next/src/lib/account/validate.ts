/** Validasi profil & tamu (tanpa dependensi, diuji `node --test`). Aturan selaras database (profiles, guest_add). */
export const NAME_MIN = 2, NAME_MAX = 100;

/** Normalisasi WhatsApp Indonesia: 08xx -> +628xx, 62xx -> +62xx; spasi/tanda baca dibuang. Kosong = "". */
export function normWa(v: string): string {
  const s = (v ?? "").replace(/[\s\-().]/g, "");
  if (!s) return "";
  if (s.startsWith("+")) return s;
  if (s.startsWith("0")) return `+62${s.slice(1)}`;
  if (s.startsWith("62")) return `+${s}`;
  return s;
}

export type ProfileError = "name" | "whatsapp";
export function validateProfile(name: string, wa: string): { ok: true; value: { fullName: string; whatsapp: string | null } } | { ok: false; error: ProfileError } {
  const n = (name ?? "").trim().replace(/\s+/g, " ");
  if (n.length < NAME_MIN || n.length > NAME_MAX || /[<>]/.test(n)) return { ok: false, error: "name" };
  const w = normWa(wa);
  if (w && !/^\+[0-9]{8,15}$/.test(w)) return { ok: false, error: "whatsapp" };
  return { ok: true, value: { fullName: n, whatsapp: w || null } };
}

/** Tamu: nama 1-100, telepon opsional `^\+?[0-9]{6,18}$` setelah normalisasi (sama dengan guest_add). */
export function validateGuest(name: string, phone: string): { ok: true; value: { name: string; phone: string | null } } | { ok: false; error: "name" | "phone" } {
  const n = (name ?? "").trim().replace(/\s+/g, " ");
  if (n.length < 1 || n.length > 100) return { ok: false, error: "name" };
  const p = normWa(phone);
  if (p && !/^\+?[0-9]{6,18}$/.test(p)) return { ok: false, error: "phone" };
  return { ok: true, value: { name: n, phone: p || null } };
}

/** Sel CSV aman dari formula injection (=, +, -, @, tab, CR diawali tanda kutip). */
export function csvCell(v: unknown): string {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** Tautan pribadi tamu. 2D/3D: /<slug>?to=<nama>&t=<token> (nama di sampul + pencatatan dibuka); Luxe: venue live. */
export function guestLink(origin: string, slug: string, pkg: string | null, name: string, token: string): string {
  if (!/^[0-9a-f]{32}$/.test(token)) return "";
  const o = origin.replace(/\/$/, "");
  if (pkg === "luxe") return `${o}/live/?t=${token}`;
  if (!slug) return "";
  return `${o}/${slug}?to=${encodeURIComponent(name)}&t=${token}`;
}

/** Tautan WhatsApp (wa.me) dengan pesan undangan; nomor dinormalisasi ke format internasional tanpa '+'. */
export function waLink(phone: string | null, message: string): string {
  const p = normWa(phone ?? "").replace(/^\+/, "");
  if (!/^[0-9]{8,15}$/.test(p)) return "";
  return `https://wa.me/${p}?text=${encodeURIComponent(message)}`;
}
