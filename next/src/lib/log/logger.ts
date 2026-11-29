/**
 * Konvensi logging server NusaMora (stdout/stderr, dibaca di dashboard Node.js Hostinger):
 * - Satu baris JSON per kejadian: { t, level, scope, event, ...fields }.
 * - `event` = kode singkat snake_case (mis. "auth_login_failed"), bukan kalimat; pesan untuk pengguna tidak dicatat.
 * - Rahasia tidak pernah dicatat: kunci yang namanya mirip password/token/secret/key/cookie/authorization/code/
 *   signature/otp/session diganti "[disamarkan]"; nilai yang tampak seperti JWT atau kunci Supabase juga disamarkan.
 * - Data pribadi (email, nama, telepon, IP) tidak dicatat; pakai ID internal bila perlu.
 * - String dipotong 200 karakter; objek bersarang maksimal 3 tingkat.
 */
export type Level = "debug" | "info" | "warn" | "error";
type Sink = (level: Level, line: string) => void;

const SECRET_KEY = /pass(word)?|token|secret|api[-_]?key|apikey|service[-_]?role|authorization|cookie|^code$|signature|otp|session|salt/i;
const SECRET_VALUE = /^(eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}|sb_(secret|publishable)_[A-Za-z0-9_-]+|SB-Mid-(server|client)-\S+)/;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
const MAX_STR = 200, MAX_DEPTH = 3;

export function redact(value: unknown, depth = 0): unknown {
  if (value == null || typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (SECRET_VALUE.test(value)) return "[disamarkan]";
    return value.replace(EMAIL, "[email]").slice(0, MAX_STR);
  }
  if (value instanceof Error) return { name: value.name, message: String(redact(value.message, depth + 1)) };
  if (depth >= MAX_DEPTH) return "[terpotong]";
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 40)) out[k] = SECRET_KEY.test(k) ? "[disamarkan]" : redact(v, depth + 1);
    return out;
  }
  return String(value).slice(0, MAX_STR);
}

const defaultSink: Sink = (level, line) => {
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
};

export function createLogger(scope: string, sink: Sink = defaultSink) {
  const emit = (level: Level, event: string, fields: Record<string, unknown> = {}) => {
    const safe = redact(fields) as Record<string, unknown>;
    sink(level, JSON.stringify({ t: new Date().toISOString(), level, scope, event: event.slice(0, 60), ...safe }));
  };
  return {
    debug: (event: string, fields?: Record<string, unknown>) => { if (process.env.NODE_ENV !== "production") emit("debug", event, fields); },
    info: (event: string, fields?: Record<string, unknown>) => emit("info", event, fields),
    warn: (event: string, fields?: Record<string, unknown>) => emit("warn", event, fields),
    error: (event: string, fields?: Record<string, unknown>) => emit("error", event, fields),
  };
}
