import { expect, test } from "@playwright/test";

test.describe("situs marketing (React Server Components, data dari Supabase tiruan)", () => {
  test("beranda: CTA ke /register, paket dan template dari server, FAQ + JSON-LD", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("hero-cta")).toHaveAttribute("href", "/register");
    await expect(page.getByTestId("plan-cards")).toContainText("Essential");
    await expect(page.getByTestId("template-grid")).toContainText("Joglo Klasik");
    await expect(page.getByText("Berapa lama undangan aktif?")).toBeVisible();
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(ld.some((x) => x.includes('"FAQPage"'))).toBe(true);
    expect(ld.some((x) => x.includes('"Organization"'))).toBe(true);
  });

  test("harga: format Rupiah, harga coret saat diskon, tombol ke /register?paket=", async ({ page }) => {
    await page.goto("/paket");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Paket & Harga");
    await expect(page.getByTestId("price-essential")).toHaveText(/Rp\s?71\.200/);
    await expect(page.getByText(/Rp\s?89\.000/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Pilih Essential" })).toHaveAttribute("href", "/register?paket=essential");
    await page.goto("/en/pricing");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Packages & Pricing");
  });

  test("template: filter paket di server; thumbnail host asing tidak dimuat (A3)", async ({ page }) => {
    const ext: string[] = []; page.on("request", (r) => { if (r.url().includes("evil.example")) ext.push(r.url()); });
    await page.goto("/template");
    await expect(page.getByTestId("template-grid").locator("li")).toHaveCount(2);
    expect(ext).toEqual([]);
    await page.goto("/template?paket=signature");
    await expect(page.getByTestId("template-grid").locator("li")).toHaveCount(1);
    await expect(page.getByTestId("template-grid")).toContainText("Bali Royal");
    await page.goto("/template?paket=ngawur");
    await expect(page.getByTestId("template-grid").locator("li")).toHaveCount(2);
  });

  test("artikel: daftar, detail, markdown aman, hreflang ke terjemahan, JSON-LD Article", async ({ page }) => {
    await page.goto("/artikel");
    await page.getByRole("link", { name: /Cara memulai/ }).click();
    await expect(page).toHaveURL(/\/artikel\/cara-memulai$/);
    await expect(page.getByTestId("article").getByRole("heading", { level: 2 })).toHaveText("Langkah");
    await expect(page.getByRole("link", { name: "paket" })).toHaveAttribute("href", "/paket");
    await expect(page.locator('article a[href^="javascript:"]')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    await expect(page.getByTestId("article")).toContainText("<script>window.__xss=1</script>");
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", /\/en\/article\/how-to-start$/);
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(ld.some((x) => x.includes('"Article"'))).toBe(true);
    expect(ld.every((x) => !x.includes("</script"))).toBe(true);
    expect((await page.goto("/artikel/tidak-ada"))?.status()).toBe(404);
    await page.goto("/en/article");
    await expect(page.getByRole("link", { name: /How to start/ })).toHaveAttribute("href", "/en/article/how-to-start");
  });

  test("sitemap.xml dan robots.txt", async ({ request }) => {
    const sm = await (await request.get("/sitemap.xml")).text();
    for (const u of ["/paket", "/template", "/artikel", "/en/pricing", "/artikel/cara-memulai", "/en/article/how-to-start"]) expect(sm, u).toContain(u);
    expect(sm).not.toContain("uji-undangan");
    const rb = await (await request.get("/robots.txt")).text();
    expect(rb).toContain("Disallow: /dashboard"); expect(rb).toContain("Disallow: /admin"); expect(rb).toContain("Sitemap:");
  });
});

test.describe("registrasi", () => {
  test("validasi server, persetujuan wajib, respons tidak membocorkan keberadaan akun", async ({ page }) => {
    await page.goto("/register?paket=signature");
    const f = page.getByTestId("register-form");
    await f.getByLabel("Nama lengkap").fill("Uji Coba");
    await f.getByLabel("Email").fill("baru@uji.test");
    await f.getByLabel("Kata sandi").fill("rahasia-panjang-1");
    await f.getByRole("button", { name: "Daftar" }).click();
    await expect(f.getByRole("alert")).toContainText("menyetujui");
    await f.getByLabel(/Syarat/).check();
    await f.getByRole("button", { name: "Daftar" }).click();
    await expect(page.getByText(/Periksa email Anda/)).toBeVisible();
    const calls = await (await page.request.get("http://127.0.0.1:54399/__calls")).json();
    const su = calls.filter((c: { fn: string }) => c.fn === "auth_signup");
    expect(su).toHaveLength(1);
    expect(su[0].args.data).toMatchObject({ full_name: "Uji Coba", plan: "signature", terms: "true" });
  });
  test("kata sandi pendek ditolak tanpa memanggil Auth", async ({ page }) => {
    await page.request.post("http://127.0.0.1:54399/__reset");
    await page.goto("/en/register");
    const f = page.getByTestId("register-form");
    await f.getByLabel("Full name").fill("Test"); await f.getByLabel("Email").fill("a@b.co"); await f.getByLabel("Password").fill("short");
    await f.getByLabel(/Terms/).check(); await f.getByRole("button", { name: "Sign up" }).click();
    await expect(f.getByRole("alert")).toContainText("at least 10");
    const calls = await (await page.request.get("http://127.0.0.1:54399/__calls")).json();
    expect(calls.filter((c: { fn: string }) => c.fn === "auth_signup")).toHaveLength(0);
  });
});

test("artikel yang tidak ada mengembalikan status 404 sungguhan (bukan soft-404)", async ({ request }) => {
  expect((await request.get("/en/article/does-not-exist")).status()).toBe(404);
});
