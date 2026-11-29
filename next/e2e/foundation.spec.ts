import { expect, test } from "@playwright/test";

// Bahasa Indonesia tanpa awalan, Inggris di /en. URL adalah sumber kebenaran: tidak ada redirect berdasarkan bahasa browser/cookie.
test("/ melayani bahasa Indonesia langsung (200, tanpa redirect)", async ({ page }) => {
  const redirects: string[] = []; page.on("response", (r) => { if (r.status() >= 300 && r.status() < 400) redirects.push(r.url()); });
  const r = await page.goto("/");
  expect(r?.status()).toBe(200); expect(redirects).toEqual([]);
  await expect(page).toHaveURL(/:3000\/$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "id");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Setiap Momen Menjadi Kenangan");
});

test("/en melayani bahasa Inggris", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Every Moment, Made Memorable.");
});

test("/id dialihkan ke / (satu URL kanonis per halaman)", async ({ page }) => {
  await page.goto("/id");
  await expect(page).toHaveURL(/:3000\/$/);
});

for (const lang of ["en-US", "fr-FR"]) {
  test(`browser ${lang} membuka / tetap mendapat bahasa Indonesia (tanpa deteksi otomatis)`, async ({ browser }) => {
    const c = await browser.newContext({ locale: lang }); const page = await c.newPage();
    const r = await page.goto("/"); expect(r?.status()).toBe(200);
    await expect(page).toHaveURL(/:3000\/$/); await expect(page.locator("html")).toHaveAttribute("lang", "id"); await c.close();
  });
}

test("cookie NEXT_LOCALE tidak mengalihkan URL yang dibagikan", async ({ browser }) => {
  const c = await browser.newContext({ locale: "id-ID" });
  await c.addCookies([{ name: "NEXT_LOCALE", value: "en", url: "http://localhost:3000" }]);
  const page = await c.newPage(); await page.goto("/");
  await expect(page).toHaveURL(/:3000\/$/); await c.close();
});

test("pergantian bahasa: / -> /en -> / tanpa pindah halaman", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("lang-switcher").getByRole("button", { name: "EN" }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Every Moment, Made Memorable.");
  await page.getByTestId("lang-switcher").getByRole("button", { name: "ID" }).click();
  await expect(page).toHaveURL(/:3000\/$/);
});

test("hreflang dan canonical: id tanpa awalan, en berawalan", async ({ page }) => {
  for (const [path, canonical] of [["/", /\/$/], ["/en", /\/en$/]] as const) {
    await page.goto(path);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical);
    await expect(page.locator('link[rel="alternate"][hreflang="id"]')).toHaveAttribute("href", /:3000\/?$|nusamora|localhost:3000$/);
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", /\/en$/);
  }
});

test("locale tidak dikenal -> 404", async ({ page }) => {
  expect((await page.goto("/fr"))?.status()).toBe(404);
  expect((await page.goto("/fr/login"))?.status()).toBe(404);
});

test("health check", async ({ request }) => {
  const r = await request.get("/api/health");
  expect([200, 503]).toContain(r.status());
  expect(r.headers()["cache-control"]).toContain("no-store");
});

test("tanpa overflow horizontal di 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  for (const p of ["/", "/en", "/masuk"]) { await page.goto(p); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p).toBe(true); }
});

test("header keamanan: CSP bernonce, frame-ancestors, nosniff", async ({ request }) => {
  const r = await request.get("/");
  const h = r.headers();
  const csp = h["content-security-policy-report-only"] ?? h["content-security-policy"];
  expect(csp).toMatch(/nonce-[A-Za-z0-9+/=]+/);
  expect(csp).toContain("frame-ancestors 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("SAMEORIGIN");
});

test("endpoint laporan CSP menerima laporan dan tidak error", async ({ request }) => {
  const r = await request.post("/api/csp-report", { data: { "csp-report": { "blocked-uri": "https://x.example/a?token=SECRET", "effective-directive": "script-src" } }, headers: { "content-type": "application/csp-report" } });
  expect(r.status()).toBe(204);
});

test("nonce CSP diteruskan ke semua <script> dan berbeda per permintaan", async ({ request }) => {
  const r = await request.get("/");
  const csp = r.headers()["content-security-policy-report-only"] ?? r.headers()["content-security-policy"] ?? "";
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
  expect(nonce).toBeTruthy();
  const tags = (await r.text()).match(/<script\b[^>]*>/g) ?? [];
  expect(tags.length).toBeGreaterThan(0);
  expect(tags.filter((t) => !t.includes(`nonce="${nonce}"`))).toEqual([]);
  const r2 = await request.get("/");
  expect(/'nonce-([^']+)'/.exec(r2.headers()["content-security-policy-report-only"] ?? r2.headers()["content-security-policy"] ?? "")?.[1]).not.toBe(nonce);
});

for (const path of ["/", "/en", "/masuk", "/halaman-tidak-ada", "/a/b/c"]) {
  test(`tanpa pelanggaran CSP di browser: ${path}`, async ({ page }) => {
    const viol: string[] = [];
    await page.exposeFunction("__viol", (v: string) => viol.push(v));
    await page.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => (window as any).__viol(`${e.effectiveDirective} ${e.blockedURI}`)));
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(viol).toEqual([]);
  });
}
