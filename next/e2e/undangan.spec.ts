import { expect, test, type Page } from "@playwright/test";

/**
 * Undangan publik /<slug> = mesin undangan 2D vanilla (assets/invite/core) yang disajikan Next, plus pratinjau draft
 * (/preview?id=) dan halaman statis vanilla (build 3D, live). Supabase = tiruan e2e/mock-supabase.mjs.
 */
const MOCK = "http://127.0.0.1:54399";
type Call = { fn: string; args: Record<string, unknown>; apikey?: string | null; auth?: boolean };
const calls = async (page: Page): Promise<Call[]> => (await page.request.get(`${MOCK}/__calls`)).json();
const reset = (page: Page) => page.request.post(`${MOCK}/__reset`);
const ID_DRAFT = "11111111-1111-4111-8111-111111111111", ID_SIG = "33333333-3333-4333-8333-333333333333";
const login = async (page: Page) => {
  await page.goto("/login");
  const f = page.getByTestId("login-form");
  await f.getByLabel("Email").fill("pelanggan@uji.test");
  await f.getByLabel("Kata sandi").fill("rahasia-panjang-1");
  await f.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
};

test.beforeEach(async ({ page }) => { await reset(page); });

test.describe("undangan publik /[slug] (mesin 2D)", () => {
  test("undangan aktif dirender mesin tema: nama, tanggal, tidak diindeks, tanpa referrer", async ({ page }) => {
    const res = await page.goto("/uji-undangan");
    expect(res?.status()).toBe(200);
    expect(res?.headers()["x-robots-tag"]).toContain("noindex");
    await expect(page.locator("#cv-nm")).toContainText("Dewi");
    await expect(page.locator("#cv-nm")).toContainText("Raka");
    await expect(page.locator(".cv-mode")).toHaveCount(0); // mode live, bukan pratinjau
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
    await expect(page).toHaveTitle(/Raka & Dewi|Dewi & Raka/); // judul diperbarui mesin setelah render
    const c = await calls(page);
    expect(c.filter((x) => x.fn === "get_public_invitation").every((x) => x.apikey === "anon-e2e")).toBe(true);
  });

  test("semua skrip bernonce, CSP tanpa 'unsafe-inline' untuk skrip, config dari env build (bukan project production)", async ({ page }) => {
    const res = await page.goto("/uji-undangan");
    const csp = res?.headers()["content-security-policy-report-only"] ?? res?.headers()["content-security-policy"] ?? "";
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
    expect(nonce).toBeTruthy();
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    const scripts = await page.locator("script[src]").evaluateAll((els) => els.map((e) => ({ src: e.getAttribute("src"), nonce: (e as HTMLScriptElement).nonce })));
    expect(scripts.map((s) => s.src)).toEqual(expect.arrayContaining(["/assets/config.js", expect.stringMatching(/^\/assets\/invite\/core\/boot\.js/)]));
    expect(scripts.every((s) => s.nonce === nonce)).toBe(true);
    const cfg = await (await page.request.get("/assets/config.js")).text();
    expect(cfg).toContain("http://127.0.0.1:54399");
    expect(cfg).not.toMatch(/ixzmogwaaajkyltcnwaf|service_role|sb_secret_/);
  });

  test("?to= mengisi nama tamu; /id/<slug> dialihkan ke bentuk tanpa awalan", async ({ page }) => {
    await page.goto("/uji-undangan?to=Budi%20Santoso");
    await expect(page.locator(".cv-to b")).toHaveText("Budi Santoso");
    await page.goto("/id/uji-undangan?to=Budi");
    await expect(page).toHaveURL(/:3000\/uji-undangan\?to=Budi$/);
  });

  test("slug tidak dikenal -> 404 sungguhan; slug berformat buruk tidak sampai ke server", async ({ page }) => {
    const r1 = await page.goto("/tidak-ada-undangan");
    expect(r1?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Halaman tidak ditemukan");
    const r2 = await page.goto("/ADMIN_x%27--");
    expect(r2?.status()).toBe(404);
    const slugs = (await calls(page)).filter((c) => c.fn === "get_public_invitation").map((c) => c.args.p_slug);
    expect(slugs).toContain("tidak-ada-undangan");
    expect(slugs.some((s) => String(s).includes("ADMIN"))).toBe(false);
  });

  test("konten berbahaya dirender sebagai teks di judul halaman dan sampul; foto/tautan non-https dibuang", async ({ page }) => {
    await page.goto("/xss-undangan");
    await expect(page.locator("#cv-nm")).toContainText("<img src=x onerror=window.__xss=1>");
    expect(await page.title()).toContain("<img src=x"); // teks, bukan elemen
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    await expect(page.locator('img[src^="javascript:"], a[href^="javascript:"]')).toHaveCount(0);
    await page.goto("/foto-asing");
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);
    await expect(page.locator('img[src*="evil.example"]')).toHaveCount(0);
  });

  test("RSVP lewat Edge Function guest-submit dengan kunci anon", async ({ page }) => {
    await page.goto("/uji-undangan?to=Budi");
    await page.locator("#open-btn").click();
    const f = page.locator("#rsvp-f");
    await expect(f.locator('input[name="name"]')).toHaveValue("Budi");
    await f.locator('textarea[name="note"]').fill("Insyaallah hadir");
    await f.getByRole("button", { name: "Kirim Konfirmasi" }).click();
    await expect.poll(async () => (await calls(page)).filter((c) => c.fn === "fn_guest-submit").length).toBe(1);
    const g = (await calls(page)).find((c) => c.fn === "fn_guest-submit")!;
    expect(g.args).toMatchObject({ action: "rsvp", slug: "uji-undangan", name: "Budi", attendance: "hadir", note: "Insyaallah hadir" });
    expect(g.auth).toBe(false);
  });
});

test.describe("pratinjau draft /preview", () => {
  test("wajib masuk (server)", async ({ page }) => {
    await page.goto(`/preview?id=${ID_DRAFT}`);
    await expect(page).toHaveURL(/\/login\?next=%2Fpreview%3Fid%3D11111111/);
  });

  test("pemilik melihat draft di bingkai: data dibaca dengan sesi pemilik (RLS), mode pratinjau", async ({ page }) => {
    await login(page);
    await reset(page);
    const res = await page.goto(`/preview?id=${ID_DRAFT}`);
    expect(res?.status()).toBe(200);
    await expect(page.getByTestId("preview-title")).toHaveText("Undangan Wedding");
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    await expect(frame.locator(".cv-mode")).toContainText("pratinjau");
    const rest = (await calls(page)).filter((c) => c.fn === "rest_invitations" && (c.args as Record<string, string>).id === `eq.${ID_DRAFT}`);
    expect(rest.some((c) => c.auth === true)).toBe(true);
    await page.getByRole("button", { name: "Desktop" }).click();
    await expect(page.getByTestId("preview-frame")).toHaveClass(/w-full/);
  });

  test("undangan orang lain -> 404; id tidak sah -> 404", async ({ page }) => {
    await login(page);
    expect((await page.goto("/preview?id=99999999-9999-4999-8999-999999999999"))?.status()).toBe(404);
    expect((await page.goto("/preview?id=bukan-uuid"))?.status()).toBe(404);
  });

  test("paket Signature: bingkai dialihkan mesin ke build 3D tema template", async ({ page }) => {
    await login(page);
    await page.goto(`/preview?id=${ID_SIG}`);
    await expect.poll(() => page.frames().some((x) => /\/assets-signature\/invite\/bali-royal\/\?.*preview=33333333/.test(x.url())), { timeout: 15_000 }).toBe(true);
  });

  test("editor punya tautan pratinjau", async ({ page }) => {
    await login(page);
    await page.goto(`/editor?id=${ID_DRAFT}`);
    await expect(page.getByTestId("editor-preview")).toHaveAttribute("href", `/preview?id=${ID_DRAFT}`);
  });
});

test.describe("halaman statis vanilla (build 3D, live, aset)", () => {
  test("folder build 3D: tanpa garis miring dialihkan, dengan garis miring dilayani + CSP halaman vanilla", async ({ page }) => {
    const r = await page.request.get("/assets-signature/invite/keraton-jawa", { maxRedirects: 0 });
    expect(r.status()).toBe(307);
    expect(new URL(r.headers()["location"]!, "http://localhost:3000").pathname).toBe("/assets-signature/invite/keraton-jawa/");
    const ok = await page.request.get("/assets-signature/invite/keraton-jawa/?demo=1");
    expect(ok.status()).toBe(200);
    expect(await ok.text()).toContain('type="importmap"');
    expect(ok.headers()["content-security-policy-report-only"] ?? ok.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
    expect((await page.request.get("/assets-signature/invite/index?demo=1&theme=bali-royal")).status()).toBe(200);
    expect((await page.request.get("/assets/vendor/three@0.169.0/build/three.module.js")).status()).toBe(200);
    // modul ES di importmap build 3D wajib bertipe JavaScript (Hostinger 30 Nov: .mjs terkirim text/plain -> 3D hitam)
    const mjs = await page.request.get("/assets/vendor/zustand@4.5.5/esm/vanilla.mjs");
    expect(mjs.status()).toBe(200);
    expect(mjs.headers()["content-type"]).toMatch(/javascript/);
  });

  test("venue live, tema 2D, dan path tak dikenal", async ({ page }) => {
    expect((await page.request.get("/live", { maxRedirects: 0 })).status()).toBe(307);
    expect((await page.request.get("/live/")).status()).toBe(200);
    expect((await page.request.get("/assets/invite/themes/index.json")).status()).toBe(200);
    expect((await page.request.get("/assets-signature/invite/tema-palsu/")).status()).toBe(404);
    expect((await page.request.get("/assets/tidak-ada")).status()).toBe(404);
    expect((await page.request.get("/assets/invite/themes/README.md")).status()).toBe(404);
  });

  test("garis miring akhir halaman aplikasi dibuang (308 ke host yang sama)", async ({ page }) => {
    const r = await page.request.get("/paket/?a=1", { maxRedirects: 0 });
    expect(r.status()).toBe(308);
    const u = new URL(r.headers()["location"]!, "http://localhost:3000");
    expect(u.host).toBe("localhost:3000");
    expect(u.pathname + u.search).toBe("/paket?a=1");
  });

  test("URL lama vanilla: /masuk -> /login dengan next; halaman MFA admin tanpa sesi -> 404 (bukan arahan ke login)", async ({ page }) => {
    const r = await page.request.get("/masuk?next=/staff", { maxRedirects: 0 });
    expect(r.status()).toBe(307);
    expect(new URL(r.headers()["location"]!, "http://localhost:3000").pathname + new URL(r.headers()["location"]!, "http://localhost:3000").search).toMatch(/^\/login\?next=(%2F|\/)staff$/);
    const k = await page.request.get("/staff/keamanan?page=x", { maxRedirects: 0 });
    expect(k.status()).toBe(404);
    expect(k.headers()["location"]).toBeUndefined();
  });
});
