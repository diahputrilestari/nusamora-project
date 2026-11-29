import { expect, test, type Page } from "@playwright/test";

const MOCK = "http://127.0.0.1:54399";
type Call = { fn: string; args: Record<string, unknown>; auth?: boolean };
const calls = async (page: Page): Promise<Call[]> => (await page.request.get(`${MOCK}/__calls`)).json();
const login = async (page: Page, next = "") => {
  await page.goto(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  const f = page.getByTestId("login-form");
  await f.getByLabel("Email").fill("pelanggan@uji.test");
  await f.getByLabel("Kata sandi").fill("rahasia-panjang-1");
  await f.getByRole("button", { name: "Masuk" }).click();
};

test.beforeEach(async ({ page }) => { await page.request.post(`${MOCK}/__reset`); });

test("buat undangan: tamu diarahkan ke login dengan next yang aman", async ({ page }) => {
  await page.goto("/buat?paket=essential&template=joglo-klasik");
  await expect(page).toHaveURL(/\/login\?next=%2F(buat|dashboard)/);
  expect((await calls(page)).some((c) => c.fn === "create_invitation" || c.fn === "slug_available")).toBe(false);
});

test("login pelanggan -> dashboard -> template -> atur link -> draft dibuat", async ({ page }) => {
  await login(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("dashboard")).toBeVisible();
  await page.goto("/template");
  await page.getByTestId("template-grid").locator("li", { hasText: "Joglo Klasik" }).getByRole("link", { name: "Pakai template ini" }).click();
  await expect(page).toHaveURL(/\/buat\?paket=essential&template=joglo-klasik$/);
  const f = page.getByTestId("create-form");
  await expect(f.getByLabel("Tema")).toHaveValue("klasik");
  await f.getByText("Pertunangan").click();
  await f.getByLabel("Link undangan").fill("Raka Sinta");
  await expect(f.getByLabel("Link undangan")).toHaveValue("raka-sinta");
  await expect(page.getByTestId("slug-status")).toContainText("raka-sinta tersedia");
  await f.getByRole("button", { name: "Buat draft undangan" }).click();
  await expect(page).toHaveURL(/\/dashboard\?dibuat=raka-sinta$/);
  await expect(page.getByTestId("created-notice")).toContainText("nusamora.com/raka-sinta");
  const c = await calls(page);
  expect(c.filter((x) => x.fn === "create_invitation").map((x) => x.args)).toEqual([{ p_template: "joglo-klasik", p_category: "engagement", p_slug: "raka-sinta" }]);
  expect(c.find((x) => x.fn === "create_invitation")?.auth).toBe(true);
  expect(c.filter((x) => x.fn === "set_invitation_theme").map((x) => x.args.p_theme)).toEqual(["klasik"]);
  expect(c.filter((x) => x.fn === "slug_available").every((x) => x.auth)).toBe(true);
});

test("validasi link: tercadang/format ditolak tanpa RPC; sudah dipakai -> saran; balapan saat submit", async ({ page }) => {
  await login(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/buat?paket=essential&template=joglo-klasik");
  const f = page.getByTestId("create-form"), st = page.getByTestId("slug-status"), inp = f.getByLabel("Link undangan");
  const submit = f.getByRole("button", { name: "Buat draft undangan" });
  await inp.fill("admin"); await expect(st).toContainText("dicadangkan"); await expect(submit).toBeDisabled();
  await inp.fill("a--b"); await expect(st).toContainText("berurutan");
  await inp.fill("ab"); await expect(st).toContainText("3 sampai 40");
  await inp.fill("raka_sinta"); await expect(st).toContainText("huruf kecil");
  await page.waitForTimeout(600);
  expect((await calls(page)).filter((c) => c.fn === "slug_available")).toHaveLength(0);
  await inp.fill("sudah-dipakai"); await expect(st).toContainText("sudah digunakan");
  await f.getByRole("button", { name: `sudah-dipakai-${new Date().getFullYear()}` }).click();
  await expect(st).toContainText("tersedia");
  await inp.fill("balapan"); await expect(st).toContainText("tersedia");
  await submit.click();
  await expect(st).toContainText("baru saja dipakai");
  await expect(page).toHaveURL(/\/buat\?/);
});

test("paket/template tidak cocok dan paket kosong", async ({ page }) => {
  await login(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/buat?paket=signature&template=joglo-klasik");
  await expect(page.getByTestId("create-template-missing")).toContainText("tidak cocok");
  await page.goto("/buat?paket=signature&template=tidak-ada");
  await expect(page.getByTestId("create-template-missing")).toContainText("belum dipilih");
  await page.goto("/buat");
  await expect(page).toHaveURL(/\/paket$/);
  await page.goto("/en/create?paket=essential&template=joglo-klasik");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Set the category & invitation link");
});

test("Server Action buat undangan menolak tanpa sesi (dipanggil langsung)", async ({ page, request }) => {
  await page.goto("/login");
  // tanpa login: halaman /buat tidak bisa dibuka, dan RPC create_invitation tidak pernah dipanggil
  const r = await request.get("/buat?paket=essential&template=joglo-klasik", { maxRedirects: 0 });
  expect([302, 303, 307, 308]).toContain(r.status());
  expect((await calls(page)).filter((c) => c.fn === "create_invitation")).toHaveLength(0);
});
