import { expect, test, type Page } from "@playwright/test";

const MOCK = "http://127.0.0.1:54399";
type Call = { fn: string; args: Record<string, unknown>; origin?: string | null; redirect?: string | null; auth?: boolean; captcha?: string | null };
const calls = async (page: Page): Promise<Call[]> => (await page.request.get(`${MOCK}/__calls`)).json();
test.beforeEach(async ({ page }) => { await page.request.post(`${MOCK}/__reset`); });

test("login dikirim dari BROWSER (IP pengguna, bukan IP server) dan berhasil masuk", async ({ page }) => {
  await page.goto("/login");
  const f = page.getByTestId("login-form");
  await f.getByLabel("Email").fill("pelanggan@uji.test"); await f.getByLabel("Kata sandi").fill("rahasia-panjang-1");
  await f.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("dashboard")).toBeVisible();
  const tok = (await calls(page)).filter((c) => c.fn === "auth_token" && c.args.email === "pelanggan@uji.test");
  expect(tok).toHaveLength(1);
  // permintaan berasal dari halaman (header Origin dikirim browser); dari Server Action tidak ada Origin
  expect(tok[0]!.origin).toMatch(/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
  // tanpa site key Turnstile, token CAPTCHA tidak dikirim dan widget tidak ditampilkan
  expect(tok[0]!.captcha).toBeNull();
  await expect(page.getByTestId("turnstile")).toHaveCount(0);
});

test("login: next yang aman dipakai setelah masuk; validasi klien tidak memanggil Auth", async ({ page }) => {
  await page.goto("/login?next=%2Fpaket");
  const f = page.getByTestId("login-form");
  await f.getByLabel("Email").fill("bukan-email"); await f.getByLabel("Kata sandi").fill("x");
  await f.getByRole("button", { name: "Masuk" }).click();
  await expect(f.getByRole("alert")).toContainText("email yang valid");
  expect((await calls(page)).filter((c) => c.fn === "auth_token")).toHaveLength(0);
  await f.getByLabel("Email").fill("pelanggan@uji.test"); await f.getByLabel("Kata sandi").fill("rahasia-panjang-1");
  await f.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL(/\/paket$/);
  await page.goto("/login?next=https%3A%2F%2Fevil.example");
  await expect(page).toHaveURL(/\/dashboard$/); // sudah masuk -> dialihkan ke dashboard, bukan ke host asing
});

test("lupa sandi: jawaban generik, tautan kembali ke callback -> /atur-password, dari browser", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Lupa kata sandi?" }).click();
  await expect(page).toHaveURL(/\/lupa-password$/);
  const f = page.getByTestId("forgot-form");
  await f.getByLabel("Email").fill("siapa.saja@uji.test");
  await f.getByRole("button", { name: "Kirim tautan" }).click();
  await expect(page.getByText(/Jika email tersebut terdaftar/)).toBeVisible();
  const r = (await calls(page)).filter((c) => c.fn === "auth_recover");
  expect(r).toHaveLength(1);
  expect(r[0]!.args.email).toBe("siapa.saja@uji.test");
  expect(r[0]!.origin).toBeTruthy();
  expect(decodeURIComponent(r[0]!.redirect ?? "")).toMatch(/\/api\/auth\/callback\?next=\/atur-password$/);
  await page.goto("/en/forgot-password");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Forgot password");
});

test("atur sandi baru: wajib sesi (server), validasi, galat sandi sama, berhasil", async ({ page }) => {
  await page.goto("/atur-password");
  await expect(page).toHaveURL(/\/login\?next=%2Fatur-password$/);
  const lf = page.getByTestId("login-form");
  await lf.getByLabel("Email").fill("pelanggan@uji.test"); await lf.getByLabel("Kata sandi").fill("rahasia-panjang-1");
  await lf.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL(/\/atur-password$/);
  const f = page.getByTestId("reset-form");
  await f.getByLabel("Kata sandi baru", { exact: true }).fill("pendek"); await f.getByLabel("Ulangi kata sandi baru").fill("pendek");
  await f.getByRole("button", { name: "Simpan kata sandi" }).click();
  await expect(f.getByRole("alert")).toContainText("minimal 10");
  await f.getByLabel("Kata sandi baru", { exact: true }).fill("sandi-baru-panjang"); await f.getByLabel("Ulangi kata sandi baru").fill("beda-sandi-panjang");
  await f.getByRole("button", { name: "Simpan kata sandi" }).click();
  await expect(f.getByRole("alert")).toContainText("tidak sama");
  expect((await calls(page)).filter((c) => c.fn === "auth_update_user")).toHaveLength(0);
  await f.getByLabel("Kata sandi baru", { exact: true }).fill("rahasia-panjang-1"); await f.getByLabel("Ulangi kata sandi baru").fill("rahasia-panjang-1");
  await f.getByRole("button", { name: "Simpan kata sandi" }).click();
  await expect(f.getByRole("alert")).toContainText("berbeda dari yang lama");
  await f.getByLabel("Kata sandi baru", { exact: true }).fill("sandi-baru-panjang"); await f.getByLabel("Ulangi kata sandi baru").fill("sandi-baru-panjang");
  await f.getByRole("button", { name: "Simpan kata sandi" }).click();
  await expect(page.getByText("Kata sandi berhasil diperbarui.")).toBeVisible();
  const u = (await calls(page)).filter((c) => c.fn === "auth_update_user");
  expect(u.at(-1)!.auth).toBe(true);
  expect(u.at(-1)!.args.passwordLength).toBe(18);
});

test("CSP mengizinkan widget Turnstile (skrip, frame, koneksi) tanpa melonggarkan script-src", async ({ request }) => {
  const r = await request.get("/login");
  const csp = r.headers()["content-security-policy"] ?? r.headers()["content-security-policy-report-only"] ?? "";
  expect(csp).toMatch(/frame-src [^;]*https:\/\/challenges\.cloudflare\.com/);
  expect(csp).toMatch(/connect-src [^;]*https:\/\/challenges\.cloudflare\.com/);
  expect(csp).toMatch(/script-src [^;]*'strict-dynamic'/);
  expect(csp).not.toMatch(/script-src [^;]*'unsafe-inline'/);
});
