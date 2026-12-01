/**
 * Model isi undangan untuk editor React. Sumber kebenaran validasi tetap RPC save_invitation / content_issue di
 * database; modul ini hanya menyiapkan bentuk data yang sama dengan editor vanilla (assets/flow.js) agar
 * undangan lama tetap terbuka dan tersimpan tanpa kehilangan kunci.
 */
import type { Category, Package } from "./slug.ts";

export type Opt = { id: string; name: string };
export type Caps = { palettes: Opt[]; fonts: Opt[] };
export type Content = Record<string, unknown> & {
  names: { a: string; b: string };
  welcome: string;
  event: { name?: string; start: string; end: string; tz: string; venue: string; address: string; maps: string };
  photos: { cover: string; gallery: string[] } & Record<string, unknown>;
  music: { enabled: boolean; track: string };
  features: { rsvp: boolean; guestbook: boolean; countdown: boolean; gift: boolean } & Record<string, unknown>;
  gift: { bank: string; number: string; holder: string; address?: string };
};

export const COMMON_KEYS = ["names", "welcome", "event", "photos", "avatars", "music", "features", "gift"] as const;
export const PKG_KEYS: Record<Package, readonly string[]> = {
  essential: ["design2d", "texts", "sections", "couple", "events", "story", "accounts"],
  signature: ["scene", "camera", "anim", "cinematic", "texts", "couple", "events", "story", "accounts"],
  luxe: ["scene", "venue", "live"],
};
export const TIMEZONES = ["WIB", "WITA", "WIT"] as const;

const DEF: Content = {
  names: { a: "", b: "" }, welcome: "", event: { start: "", end: "", tz: "WIB", venue: "", address: "", maps: "" },
  photos: { cover: "", gallery: [] }, music: { enabled: true, track: "paulyudin-romantic-wedding-song" },
  features: { rsvp: true, guestbook: true, countdown: true, gift: false }, gift: { bank: "", number: "", holder: "" },
};

/** Opsi kemampuan template: string atau {id,name}. */
export function toOpts(a: unknown): Opt[] {
  return (Array.isArray(a) ? a : []).flatMap((x): Opt[] => {
    if (typeof x === "string" && x) return [{ id: x, name: x }];
    if (x && typeof x === "object" && typeof (x as { id?: unknown }).id === "string") {
      const o = x as { id: string; name?: unknown };
      return [{ id: o.id, name: typeof o.name === "string" && o.name ? o.name : o.id }];
    }
    return [];
  });
}
export const capsFrom = (raw: unknown): Caps => {
  const c = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return { palettes: toOpts(c.palettes), fonts: toOpts(c.fonts) };
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/** Gabung dalam (b menimpa a), array diganti utuh — sama dengan merge() editor lama. */
export function deepMerge<T extends Record<string, unknown>>(a: T, b: unknown): T {
  const o: Record<string, unknown> = structuredClone(a);
  if (!isObj(b)) return o as T;
  for (const [k, v] of Object.entries(b)) {
    if (isObj(v) && isObj(o[k])) o[k] = deepMerge(o[k] as Record<string, unknown>, v);
    else if (v !== null && v !== undefined) o[k] = structuredClone(v);
  }
  return o as T;
}

export function packageDefaults(pkg: Package, caps: Caps): Record<string, unknown> {
  if (pkg === "essential") return {
    design2d: { palette: caps.palettes[0]?.id ?? "lavender", font: caps.fonts[0]?.id ?? "romantic", accent: "" },
    texts: { opening: "", quote: "", closing: "" }, sections: { gallery: true, map: true },
  };
  return {};
}

/** Isi lengkap untuk editor: bawaan + bawaan paket + isi tersimpan (isi tersimpan menang). */
export function fullContent(pkg: Package, caps: Caps, saved: unknown): Content {
  return deepMerge(deepMerge(DEF, packageDefaults(pkg, caps)), saved);
}

/** Isi yang dikirim ke save_invitation: hanya kunci yang diizinkan paket (content_issue menolak kunci lain). */
export function contentForSave(pkg: Package, c: Content): Record<string, unknown> {
  const allowed = new Set<string>([...COMMON_KEYS, ...PKG_KEYS[pkg]]);
  return Object.fromEntries(Object.entries(c).filter(([k]) => allowed.has(k)));
}

export const COUPLE_CATEGORIES: readonly Category[] = ["wedding", "engagement"];
/** Kategori yang punya isian nama kedua (pasangan / orang tua / penyelenggara). */
export const hasSecondName = (cat: Category): boolean => cat !== "birthday" && cat !== "graduation";

export function titleOf(cat: Category, names: { a: string; b: string }, fallback: string): string {
  const a = names.a.trim(), b = names.b.trim();
  if (a && b && COUPLE_CATEGORIES.includes(cat)) return `${a} & ${b}`.slice(0, 120);
  return (a || fallback).slice(0, 120);
}

export type CheckKey = "name" | "partner" | "date" | "start" | "venue" | "cover" | "gallery" | "design";
/** Kelengkapan (sama dengan baseChecks + extraChecks editor lama). */
export function checks(pkg: Package, cat: Category, c: Content, date: string): { key: CheckKey; ok: boolean }[] {
  const r: { key: CheckKey; ok: boolean }[] = [{ key: "name", ok: !!c.names.a.trim() }];
  if (COUPLE_CATEGORIES.includes(cat)) r.push({ key: "partner", ok: !!c.names.b.trim() });
  r.push({ key: "date", ok: !!date }, { key: "start", ok: !!c.event.start }, { key: "venue", ok: !!c.event.venue.trim() },
    { key: "cover", ok: !!c.photos.cover }, { key: "gallery", ok: c.photos.gallery.length > 0 });
  if (pkg === "essential") {
    const d = isObj(c.design2d) ? c.design2d : {};
    r.push({ key: "design", ok: !!(d.theme || d.palette) });
  }
  return r;
}

/** Path objek Storage dari URL publik milik pengguna ini (untuk menghapus foto). null bila bukan milik pengguna. */
export function storagePathOf(url: string, userId: string): string | null {
  const m = /\/storage\/v1\/object\/public\/invitation-media\/(.+)$/.exec(url);
  if (!m) return null;
  const p = decodeURIComponent(m[1]!);
  return p.startsWith(`${userId}/`) && !p.includes("..") ? p : null;
}

/** Path unggahan: <uid>/<undangan>/<waktu>-<acak>.webp (wajib diawali uid: kebijakan Storage + save_invitation). */
export const uploadPath = (userId: string, invitationId: string, now: number, rand: string): string =>
  `${userId}/${invitationId}/${now}-${rand.replace(/[^a-z0-9]/g, "").slice(0, 8) || "x"}.webp`;

/** Lagu latar yang boleh dipilih (berkas di /live/audio/<slug>.mp3, lisensi Pixabay). Harus sama dengan assets/flow.js. */
export const MUSIC_TRACKS = [
  { slug: "paulyudin-romantic-wedding-song", label: "Romantic Wedding Song - Paulyudin", group: "wedding" },
  { slug: "andriig-wedding-music", label: "Wedding Music - Andriig", group: "wedding" },
  { slug: "leberch-love-song", label: "Love Song - Leberch", group: "wedding" },
  { slug: "strainsofpoise-bollymoon-light", label: "Bollymoon Light - StrainsOfPoise", group: "wedding" },
  { slug: "ejah-happy-birthday-1", label: "Happy Birthday 1 - Ejah Music", group: "birthday" },
  { slug: "ejah-happy-birthday-2", label: "Happy Birthday 2 - Ejah Music", group: "birthday" },
  { slug: "ejah-happy-birthday-3", label: "Happy Birthday 3 - Ejah Music", group: "birthday" },
  { slug: "leberch-happy-birthday", label: "Happy Birthday - Leberch", group: "birthday" },
  { slug: "nastelbom-happy-birthday-1", label: "Happy Birthday 1 - Nastelbom", group: "birthday" },
  { slug: "nastelbom-happy-birthday-2", label: "Happy Birthday 2 - Nastelbom", group: "birthday" },
  { slug: "atlasaudio-birthday", label: "Birthday - Atlas Audio", group: "birthday" },
] as const;
