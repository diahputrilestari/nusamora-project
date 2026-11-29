import { expect, test } from "@playwright/test";

// Regresi: karakter aneh di alamat TIDAK boleh membuat server macet (dulu %27 menggantung sampai timeout lalu 500).
const PATHS = ["/x%27y", "/a%27b/c", "/zz%27--", "/ADMIN_x%27--", "/ADMIN_x", "/a--b", "/%22x%22", "/%3Cscript%3E", "/a%5Cb", "/a%60b", "/a%7Cb", "/a%7Cb/c", "/a%7B%7D", "/a%5Eb", "/a%3Bb", "/a%00b", "/%C3%A9", "/%E0%A4%A"];
for (const p of PATHS) {
  test(`alamat aneh ${p} -> 400/404 cepat`, async ({ page }) => {
    test.setTimeout(15_000);
    const t0 = Date.now();
    const r = await page.goto(p, { timeout: 8_000 });
    expect([400, 404]).toContain(r?.status());
    expect(Date.now() - t0).toBeLessThan(5_000);
  });
}
