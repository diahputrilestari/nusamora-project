import { expect, test, type Page } from "@playwright/test";

const MOCK = "http://127.0.0.1:54399";
type Call = { fn: string; args: Record<string, unknown> };
const calls = async (page: Page): Promise<Call[]> => (await page.request.get(`${MOCK}/__calls`)).json();
test.beforeEach(async ({ page }) => { await page.request.post(`${MOCK}/__reset`); });

test.describe("resolusi rute", () => {
  test("rute tercadang tidak pernah dianggap slug undangan (tidak ada RPC), walau undangan bernama sama ada", async ({ page }) => {
    expect((await page.goto("/cari-teman"))?.status()).toBe(404);
    // URL lama vanilla dialihkan ke rute Next (bukan slug undangan)
    for (const [p, to] of [["/masuk", /\/login$/], ["/akun", /\/login\?next=%2Fdashboard$/], ["/konten", /\/artikel$/]] as const) { await page.goto(p); await expect(page, p).toHaveURL(to); }
    // Path bahasa lain di bawah /en: next-intl mengarahkan ke path yang benar (atau 404), tidak pernah dianggap slug undangan.
    for (const [p, to] of [["/en/paket", "/en/pricing"], ["/en/artikel", "/en/article"]] as const) {
      const r = await page.goto(p);
      expect(r?.status() === 404 || new URL(page.url()).pathname === to, `${p} -> ${page.url()} (${r?.status()})`).toBe(true);
    }
    expect((await page.goto("/paket"))?.status()).toBe(200);
    expect((await page.goto("/login"))?.status()).toBe(200);
    await expect(page.getByTestId("login-form")).toBeVisible();
    const slugs = (await calls(page)).filter((c) => c.fn === "get_public_invitation").map((c) => c.args.p_slug);
    expect(slugs).toEqual([]);
  });

  test("undangan /en/<slug> melayani undangan yang sama (isi dan mesin undangan berbahasa Indonesia)", async ({ page }) => {
    expect((await page.goto("/en/uji-undangan"))?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", "id");
    await expect(page.locator("#cv-nm")).toContainText("Dewi");
  });

  test("foto sampul dari host asing tidak dimuat (A3)", async ({ page }) => {
    const ext: string[] = []; page.on("request", (r) => { if (r.url().includes("evil.example")) ext.push(r.url()); });
    await page.goto("/foto-asing");
    await expect(page.locator("#cv-nm")).toContainText("Asing");
    await expect(page.locator('img[src*="evil.example"]')).toHaveCount(0);
    expect(ext).toEqual([]);
  });

  test("nama internal bahasa lain tidak menjadi halaman kedua (/pricing di id, /paket di en)", async ({ page }) => {
    const r = await page.goto("/pricing");
    if (r?.status() === 200) await expect(page).toHaveURL(/\/paket(\?|$)/); else expect(r?.status()).toBe(404);
  });
});

test.describe("perlindungan rute (server-side)", () => {
  test("dashboard tanpa sesi -> halaman masuk dengan next yang benar (id dan en)", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
    await page.goto("/en/dashboard");
    await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fdashboard$/);
  });

  test("panel admin tanpa sesi -> 404 standar seperti alamat acak (tidak ada arahan ke login yang membocorkan alamat)", async ({ request }) => {
    const acak = await request.get("/zz-tidak-ada-xyz", { maxRedirects: 0 });
    for (const p of ["/staff", "/staff/keamanan", "/admin", "/admin-keamanan", "/legacy-admin"]) {
      const r = await request.get(p, { maxRedirects: 0 });
      expect(r.status(), p).toBe(acak.status());
      expect(r.headers()["location"], p).toBeUndefined();
      expect(await r.text(), p).not.toContain("admin-home");
    }
  });

  test("halaman privat tidak diindeks", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});

test.describe("masuk", () => {
  test("kredensial salah -> pesan generik, password tidak dikirim ke log/URL", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("orang@uji.test");
    await page.getByLabel("Kata sandi").fill("salah-sekali");
    await page.getByRole("button", { name: "Masuk" }).click();
    await expect(page.getByTestId("login-form").getByRole("alert")).toHaveText("Email atau kata sandi tidak cocok.");
    expect(page.url()).not.toContain("salah-sekali");
    const t = (await calls(page)).filter((c) => c.fn === "auth_token");
    expect(t).toHaveLength(1); expect(t[0]!.args).toEqual({ email: "orang@uji.test", hasPassword: true });
  });

  test("batas laju Auth -> pesan ramah", async ({ page }) => {
    await page.goto("/en/login");
    await page.getByLabel("Email").fill("ratelimit@uji.test");
    await page.getByLabel("Password").fill("apa-saja-123");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByTestId("login-form").getByRole("alert")).toHaveText("Too many attempts. Please try again in a few minutes.");
  });

  test("input tidak valid ditolak server tanpa memanggil Auth", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("bukan-email");
    await page.getByLabel("Kata sandi").fill("123");
    await page.getByRole("button", { name: "Masuk" }).click();
    await expect(page.getByTestId("login-form").getByRole("alert")).toContainText("Isi email yang valid");
    expect((await calls(page)).filter((c) => c.fn === "auth_token")).toHaveLength(0);
  });

  for (const bad of ["//evil.com", "https://evil.com/x", "/\\evil.com", "%2F%2Fevil.com"]) {
    test(`?next=${bad} tidak bisa dipakai open redirect`, async ({ page }) => {
      await page.goto(`/login?next=${encodeURIComponent(bad)}`);
      const v = await page.locator('input[name="next"]').inputValue();
      expect(v.startsWith("/") && !v.startsWith("//") && !v.includes("evil")).toBe(true);
    });
  }
});
