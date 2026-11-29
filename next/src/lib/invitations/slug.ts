import { isReservedSegment } from "../routing/routes.ts";

/** Kategori acara yang diterima RPC create_invitation (backend/package-schema.sql). */
export const CATEGORIES = ["wedding", "engagement", "birthday", "graduation", "aqiqah", "seminar", "corporate", "other"] as const;
export type Category = (typeof CATEGORIES)[number];
export const PACKAGES = ["essential", "signature", "luxe"] as const;
export type Package = (typeof PACKAGES)[number];

export const isCategory = (v: unknown): v is Category => typeof v === "string" && (CATEGORIES as readonly string[]).includes(v);
export const isPackage = (v: unknown): v is Package => typeof v === "string" && (PACKAGES as readonly string[]).includes(v);

/** Ketikan pengguna -> bentuk slug (huruf kecil, spasi jadi tanda hubung). Tidak membuang karakter lain: pengguna perlu tahu. */
export const normalizeSlugInput = (v: string): string => v.toLowerCase().replace(/\s+/g, "-").slice(0, 40);

export type SlugRules = { len: boolean; chars: boolean; edge: boolean };
export type SlugLocal = { state: "idle" } | { state: "bad"; code: "len" | "chars" | "edge" | "reserved"; rules: SlugRules } | { state: "ok"; rules: SlugRules };

/** Pemeriksaan lokal (sama dengan aturan DB). Ketersediaan tetap diputuskan server (slug_available). */
export function checkSlugLocal(s: string): SlugLocal {
  if (!s) return { state: "idle" };
  const rules: SlugRules = { len: s.length >= 3 && s.length <= 40, chars: /^[a-z0-9-]+$/.test(s), edge: !/^-|-$|--/.test(s) };
  if (!rules.chars) return { state: "bad", code: "chars", rules };
  if (!rules.len) return { state: "bad", code: "len", rules };
  if (!rules.edge) return { state: "bad", code: "edge", rules };
  if (isReservedSegment(s)) return { state: "bad", code: "reserved", rules };
  return { state: "ok", rules };
}

/** Saran saat slug sudah dipakai. */
export const slugSuggestions = (s: string, year: number): string[] =>
  [`${s}-${year}`, `${s}-undangan`, `undangan-${s}`].filter((x) => x.length <= 40 && checkSlugLocal(x).state === "ok");
