const PAY_HOSTS = ["app.midtrans.com", "app.sandbox.midtrans.com"];
/** Hanya halaman pembayaran Midtrans yang boleh menjadi tujuan redirect (mencegah open redirect dari respons/DB). */
export function isPaymentUrl(u: unknown): u is string {
  if (typeof u !== "string") return false;
  try { const x = new URL(u); return x.protocol === "https:" && PAY_HOSTS.includes(x.host) && !x.username && !x.password; } catch { return false; }
}
