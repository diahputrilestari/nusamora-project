import { expect, test, type Page } from "@playwright/test";

const MOCK = "http://127.0.0.1:54399";
type Call = { fn: string; args: Record<string, unknown>; auth?: boolean };
const calls = async (page: Page): Promise<Call[]> => (await page.request.get(`${MOCK}/__calls`)).json();
const reset = (page: Page) => page.request.post(`${MOCK}/__reset`);
const ID_DRAFT = "11111111-1111-4111-8111-111111111111";
const login = async (page: Page) => {
  await page.goto("/login");
  const f = page.getByTestId("login-form");
  await f.getByLabel("Email").fill("pelanggan@uji.test");
  await f.getByLabel("Kata sandi").fill("rahasia-panjang-1");
  await f.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
};

test.beforeEach(async ({ page }) => { await reset(page); });

test.describe("pengaturan akun", () => {
  test("wajib masuk; kembali ke halaman akun setelah login", async ({ page }) => {
    await page.goto("/dashboard/akun");
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard%2Fakun/);
  });

  test("profil: validasi, simpan nama + WhatsApp ternormalisasi hanya untuk baris sendiri", async ({ page }) => {
    await login(page);
    await page.getByTestId("account-link").click();
    await expect(page).toHaveURL(/\/dashboard\/akun$/);
    const f = page.getByTestId("profile-form");
    await expect(f.getByLabel("Email")).toHaveValue("pelanggan@uji.test");
    await expect(f.getByLabel("Nama lengkap")).toHaveValue("Pelanggan Uji");
    await f.getByLabel("Nomor WhatsApp (opsional)").fill("12ab");
    await f.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(f.getByText("Nomor WhatsApp belum benar")).toBeVisible();
    await f.getByLabel("Nama lengkap").fill("Dewi Lestari");
    await f.getByLabel("Nomor WhatsApp (opsional)").fill("0812-3456-7890");
    await f.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(f.getByText("Profil diperbarui.")).toBeVisible();
    const patch = (await calls(page)).filter((c) => c.fn === "rest_profiles_patch");
    expect(patch).toHaveLength(1);
    expect(patch[0]!.args).toMatchObject({ id: "eq.00000000-0000-4000-8000-0000000000aa", body: { full_name: "Dewi Lestari", whatsapp: "+6281234567890" } });
    expect(Object.keys(patch[0]!.args.body as object).sort()).toEqual(["full_name", "whatsapp"]);
  });

  test("ganti sandi dari browser: validasi, sandi sama ditolak, berhasil", async ({ page }) => {
    await login(page);
    await page.goto("/dashboard/akun");
    const f = page.getByTestId("password-form");
    await f.locator('input[name="password"]').fill("pendek");
    await f.locator('input[name="confirm"]').fill("pendek");
    await f.getByRole("button", { name: "Perbarui kata sandi" }).click();
    await expect(f.getByText("Kata sandi minimal 10 karakter.")).toBeVisible();
    await f.locator('input[name="password"]').fill("rahasia-panjang-1");
    await f.locator('input[name="confirm"]').fill("rahasia-panjang-1");
    await f.getByRole("button", { name: "Perbarui kata sandi" }).click();
    await expect(f.getByText("harus berbeda")).toBeVisible();
    await f.locator('input[name="password"]').fill("sandi-baru-yang-kuat");
    await f.locator('input[name="confirm"]').fill("sandi-baru-yang-kuat");
    await f.getByRole("button", { name: "Perbarui kata sandi" }).click();
    await expect(f.getByText("Kata sandi diperbarui.")).toBeVisible();
    const u = (await calls(page)).filter((c) => c.fn === "auth_update_user");
    expect(u.map((c) => c.args.passwordLength)).toEqual([17, 20]);
  });
});

test.describe("manajemen tamu", () => {
  test("wajib masuk; undangan orang lain 404", async ({ page }) => {
    await page.goto(`/dashboard/tamu?id=${ID_DRAFT}`);
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard%2Ftamu%3Fid%3D11111111/);
    await login(page);
    expect((await page.goto("/dashboard/tamu?id=99999999-9999-4999-8999-999999999999"))?.status()).toBe(404);
  });

  test("statistik + daftar tamu, tautan pribadi, tambah/validasi/tandai/hapus", async ({ page }) => {
    await login(page);
    await page.getByTestId("guests-link").first().click();
    await expect(page.getByTestId("guests-title")).toHaveText("Undangan Wedding");
    await expect(page.locator('[data-stat="total"]')).toHaveText("1");
    await expect(page.locator('[data-stat="rsvp"]')).toHaveText("2"); // 1 tautan pribadi + 1 kiriman publik
    const row = page.locator('[data-guest="Budi"]');
    await expect(row).toContainText("Dibuka (2x)");
    await expect(row.getByTestId("copy-link")).toHaveAttribute("data-link", `http://localhost:3000/raka-sinta?to=Budi&t=${"a".repeat(32)}`);
    await expect(row.getByRole("link", { name: "Kirim WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/62812345678\?text=/);

    const add = page.getByTestId("guest-add");
    await add.getByRole("button", { name: "Tambah tamu" }).click();
    await expect(page.getByText("Isi nama tamu")).toBeVisible();
    await add.getByLabel("Nama tamu").fill("Citra");
    await add.getByLabel("WhatsApp (opsional)").fill("0813 2222 3333");
    await add.getByRole("button", { name: "Tambah tamu" }).click();
    await expect(page.getByText("Tamu ditambahkan.")).toBeVisible();
    await expect(page.locator('[data-guest="Citra"]')).toBeVisible();
    expect((await calls(page)).find((c) => c.fn === "guest_add")?.args).toEqual({ p_inv: ID_DRAFT, p_name: "Citra", p_phone: "+6281322223333" });

    await add.getByLabel("Nama tamu").fill("LIMIT");
    await add.getByRole("button", { name: "Tambah tamu" }).click();
    await expect(page.getByText("Terlalu banyak perubahan")).toBeVisible();

    await page.locator('[data-guest="Citra"]').getByRole("button", { name: "Tandai terkirim" }).click();
    await expect(page.locator('[data-guest="Citra"]')).toContainText("Terkirim");
    page.once("dialog", (d) => d.accept());
    await page.locator('[data-guest="Citra"]').getByRole("button", { name: "Hapus" }).click();
    await expect(page.locator('[data-guest="Citra"]')).toHaveCount(0);
  });

  test("RSVP gabungan + saring; ucapan sebagai teks, sembunyikan sesuai sumber", async ({ page }) => {
    await login(page);
    await page.goto(`/dashboard/tamu?id=${ID_DRAFT}&tab=rsvp`);
    const t = page.getByTestId("rsvp-table");
    await expect(t.locator("tbody tr")).toHaveCount(2);
    await page.getByLabel("Saring status").selectOption("tidak_hadir");
    await expect(t.locator("tbody tr")).toHaveCount(1);
    await expect(t).toContainText("=cmd|"); // tampil sebagai teks; CSV menetralkan formula (uji unit csvCell)
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Unduh CSV" }).click();
    const file = await (await dl).path();
    const csv = (await import("node:fs")).readFileSync(file!, "utf8");
    expect(csv).toContain(`"'=cmd|`);

    await page.getByRole("tab", { name: /Ucapan/ }).click();
    const list = page.getByTestId("wish-list");
    await expect(list).toContainText("<b>Bahagia</b> selalu");
    await expect(list.locator("b", { hasText: "Bahagia" })).toHaveCount(0);
    await list.locator("li", { hasText: "Ani" }).getByRole("button", { name: "Sembunyikan" }).click();
    await expect(page.getByText("Perubahan disimpan.")).toBeVisible();
    await list.locator("li", { hasText: "Selamat ya" }).getByRole("button", { name: "Sembunyikan" }).click();
    const c = await calls(page);
    expect(c.find((x) => x.fn === "set_wish_hidden")?.args).toEqual({ p_id: "cccccccc-0000-4000-8000-000000000001", p_hidden: true });
    await expect.poll(async () => (await calls(page)).find((x) => x.fn === "wish_set_visible")?.args).toEqual({ p_id: "bbbbbbbb-0000-4000-8000-000000000001", p_visible: false });
    await expect(list.locator("li", { hasText: "Ani" }).getByRole("button", { name: "Hapus" })).toHaveCount(0); // ucapan publik tidak bisa dihapus, hanya disembunyikan
  });

  test("tautan pribadi ?t= mencatat dibuka (guest_open) dengan kunci anon", async ({ page }) => {
    await page.goto(`/uji-undangan?to=Budi&t=${"a".repeat(32)}`);
    await expect(page.locator(".cv-to b")).toHaveText("Budi");
    await expect.poll(async () => (await calls(page)).filter((c) => c.fn === "guest_open").length).toBe(1);
  });
});
