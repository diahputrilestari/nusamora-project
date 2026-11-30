import { expect, test, type Page } from "@playwright/test";

const MOCK = "http://127.0.0.1:54399";
const UID = "00000000-0000-4000-8000-0000000000aa";
const ID_DRAFT = "11111111-1111-4111-8111-111111111111", ID_PEND = "22222222-2222-4222-8222-222222222222";
const ID_SIG = "33333333-3333-4333-8333-333333333333", ID_INCOMPLETE = "44444444-4444-4444-8444-444444444444";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");
type Call = { fn: string; args: Record<string, unknown> & { p_content?: Record<string, any> }; auth?: boolean; origin?: string | null };
const calls = async (page: Page): Promise<Call[]> => (await page.request.get(`${MOCK}/__calls`)).json();
const saves = async (page: Page) => (await calls(page)).filter((c) => c.fn === "save_invitation");
const login = async (page: Page) => {
  await page.goto("/login");
  const f = page.getByTestId("login-form");
  await f.getByLabel("Email").fill("pelanggan@uji.test");
  await f.getByLabel("Kata sandi").fill("rahasia-panjang-1");
  await f.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
};
const saved = (page: Page) => expect(page.getByTestId("save-status")).toHaveAttribute("data-state", "ok", { timeout: 10_000 });

test.beforeEach(async ({ page }) => { await page.request.post(`${MOCK}/__reset`); });

test("editor: simpan otomatis lewat save_invitation, judul dari nama, hanya kunci paket Essential", async ({ page }) => {
  await login(page);
  await page.goto(`/editor?id=${ID_DRAFT}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Undangan Wedding");
  await page.getByLabel("Nama mempelai wanita").fill("Dewi");
  await page.getByLabel("Nama mempelai pria").fill("Raka");
  await expect(page.getByTestId("editor-title")).toHaveText("Dewi & Raka");
  await page.getByLabel("Tanggal acara").fill("2027-03-14");
  await page.getByLabel("Jam mulai").fill("10:00");
  await page.getByLabel("Nama lokasi").fill("Gedung Kenanga");
  await page.getByTestId("sec-design").getByText("Emas").click();
  await saved(page);
  const last = (await saves(page)).at(-1)!;
  expect(last.auth).toBe(true);
  expect(last.args).toMatchObject({ p_id: ID_DRAFT, p_title: "Dewi & Raka", p_event_date: "2027-03-14" });
  expect(last.args.p_content).toMatchObject({ names: { a: "Dewi", b: "Raka" }, event: { start: "10:00", venue: "Gedung Kenanga", tz: "WIB" }, design2d: { palette: "gold", font: "classic" } });
  expect(Object.keys(last.args.p_content!).every((k) => ["names", "welcome", "event", "photos", "music", "features", "gift", "design2d", "texts", "sections"].includes(k))).toBe(true);
  // beberapa ketikan cepat -> sedikit panggilan simpan (debounce), bukan satu per huruf
  expect((await saves(page)).length).toBeLessThan(6);
});

test("foto: unggah sampul + galeri ke Storage milik pengguna, hapus foto galeri", async ({ page }) => {
  await login(page);
  await page.goto(`/editor?id=${ID_DRAFT}`);
  await page.getByTestId("cover-input").setInputFiles({ name: "sampul.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByTestId("cover-preview")).toHaveAttribute("data-has", "1");
  await page.getByTestId("gallery-input").setInputFiles([
    { name: "a.png", mimeType: "image/png", buffer: PNG }, { name: "b.png", mimeType: "image/png", buffer: PNG },
  ]);
  await expect(page.getByTestId("gallery").locator("li")).toHaveCount(2);
  await saved(page);
  const up = (await calls(page)).filter((c) => c.fn === "storage_post");
  expect(up).toHaveLength(3);
  for (const u of up) { expect(u.auth).toBe(true); expect(String(u.args.path)).toMatch(new RegExp(`^${UID}/${ID_DRAFT}/\\d+-[a-z0-9]+\\.webp$`)); }
  const ph = (await saves(page)).at(-1)!.args.p_content!.photos;
  expect(ph.cover).toContain(`/storage/v1/object/public/invitation-media/${UID}/${ID_DRAFT}/`);
  expect(ph.gallery).toHaveLength(2);
  await page.getByRole("button", { name: "Hapus foto 1" }).click();
  await expect(page.getByTestId("gallery").locator("li")).toHaveCount(1);
  await expect.poll(async () => (await saves(page)).at(-1)!.args.p_content!.photos.gallery.length, { timeout: 10_000 }).toBe(1);
  await expect.poll(async () => (await calls(page)).filter((c) => c.fn === "storage_delete").length).toBe(1);
  // berkas bukan gambar ditolak di klien
  await page.getByTestId("cover-input").setInputFiles({ name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("halo") });
  await expect(page.getByTestId("sec-photos").getByRole("alert")).toHaveText("Hanya PNG, JPG, atau WebP.");
});

test("publikasi: data belum lengkap ditahan di klien; lengkap -> Edge Function checkout -> halaman Midtrans", async ({ page }) => {
  await page.route("https://app.sandbox.midtrans.com/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<h1>Midtrans tiruan</h1>" }));
  await login(page);
  await page.goto(`/editor?id=${ID_DRAFT}`);
  await page.getByRole("button", { name: "Publikasikan & bayar" }).click();
  await expect(page.getByTestId("val-summary")).toContainText("Foto sampul");
  expect((await calls(page)).filter((c) => c.fn === "fn_midtrans-checkout")).toHaveLength(0);
  await page.getByLabel("Nama mempelai wanita").fill("Dewi"); await page.getByLabel("Nama mempelai pria").fill("Raka");
  await page.getByLabel("Tanggal acara").fill("2027-03-14"); await page.getByLabel("Jam mulai").fill("10:00"); await page.getByLabel("Nama lokasi").fill("Gedung");
  await page.getByTestId("cover-input").setInputFiles({ name: "s.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByTestId("cover-preview")).toHaveAttribute("data-has", "1");
  await page.getByTestId("gallery-input").setInputFiles({ name: "g.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByTestId("gallery").locator("li")).toHaveCount(1);
  await page.getByRole("button", { name: "Publikasikan & bayar" }).click();
  await expect(page).toHaveURL("https://app.sandbox.midtrans.com/snap/v4/redirection/tok-uji");
  const co = (await calls(page)).filter((c) => c.fn === "fn_midtrans-checkout");
  expect(co).toHaveLength(1);
  expect(co[0]!.args).toEqual({ invitation_id: ID_DRAFT, plan_id: "essential" });
  expect(co[0]!.auth).toBe(true);
  expect(co[0]!.origin).toMatch(/^https?:\/\//);
  // simpan terakhir terjadi SEBELUM checkout (data yang dibayar = data tersimpan)
  const c = await calls(page);
  expect(c.findLastIndex((x) => x.fn === "save_invitation")).toBeLessThan(c.findIndex((x) => x.fn === "fn_midtrans-checkout"));
});

test("publikasi ditolak server (data_belum_lengkap) -> pesan + daftar kekurangan", async ({ page }) => {
  await login(page);
  await page.goto(`/editor?id=${ID_INCOMPLETE}`);
  await page.getByLabel("Nama acara", { exact: true }).fill("Seminar AI"); await page.getByLabel("Jam mulai").fill("09:00"); await page.getByLabel("Nama lokasi").fill("Aula");
  await page.getByTestId("cover-input").setInputFiles({ name: "s.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByTestId("cover-preview")).toHaveAttribute("data-has", "1");
  await page.getByTestId("gallery-input").setInputFiles({ name: "g.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByTestId("gallery").locator("li")).toHaveCount(1);
  await page.getByRole("button", { name: "Publikasikan & bayar" }).click();
  await expect(page.getByTestId("checkout-form").getByRole("alert")).toContainText("Data undangan belum lengkap.");
  await expect(page.getByTestId("checkout-form").getByRole("alert")).toContainText("Foto sampul");
});

test("akses: undangan orang lain 404; menunggu pembayaran terkunci; Signature mempertahankan kunci 3D", async ({ page }) => {
  await login(page);
  expect((await page.goto("/editor?id=99999999-9999-4999-8999-999999999999"))?.status()).toBe(404);
  expect((await page.goto("/editor?id=bukan-uuid"))?.status()).toBe(404);
  await page.goto(`/editor?id=${ID_PEND}`);
  await expect(page.getByLabel("Nama mempelai wanita")).toBeDisabled();
  await expect(page.getByRole("link", { name: "Lihat pembayaran" })).toHaveAttribute("href", "/pembayaran?order_id=NM-ORDER-2222");
  await expect(page.getByRole("button", { name: "Lanjutkan pembayaran" })).toBeVisible();
  await page.goto(`/editor?id=${ID_SIG}`);
  await expect(page.getByTestId("pkg-notice")).toBeVisible();
  await expect(page.getByTestId("sec-design")).toHaveCount(0);
  await page.getByLabel("Nama yang berulang tahun").fill("Sinta Ayu");
  await expect.poll(async () => (await saves(page)).length, { timeout: 10_000 }).toBeGreaterThan(0);
  const last = (await saves(page)).at(-1)!;
  expect(last.args.p_content).toMatchObject({ names: { a: "Sinta Ayu" }, scene: { preset: "pura" }, camera: { speed: 3 } });
  expect(last.args.p_content).not.toHaveProperty("design2d");
});

test("pembayaran: status dari database, bukan dari URL; cek status & batalkan lewat Edge Function", async ({ page }) => {
  await login(page);
  await page.goto("/pembayaran?order_id=NM-ORDER-2222&transaction_status=settlement");
  await expect(page.getByTestId("payment-status")).toHaveAttribute("data-status", "pending");
  await expect(page.getByTestId("pay-continue")).toHaveAttribute("href", "https://app.sandbox.midtrans.com/snap/v4/redirection/tok-pending");
  await page.getByRole("button", { name: "Cek status" }).click();
  await expect.poll(async () => (await calls(page)).filter((c) => c.fn === "fn_midtrans-sync").map((c) => c.args)).toEqual([{ order_id: "NM-ORDER-2222" }]);
  await page.getByRole("button", { name: "Batalkan pembayaran" }).click();
  await expect.poll(async () => (await calls(page)).filter((c) => c.fn === "fn_midtrans-checkout").map((c) => c.args)).toEqual([{ action: "cancel", order_id: "NM-ORDER-2222" }]);
  await page.goto("/pembayaran?order_id=NM-PAID-0001");
  await expect(page.getByTestId("payment-status")).toHaveAttribute("data-status", "paid");
  await expect(page.getByTestId("payment")).toContainText("INV-2026-0001");
  await expect(page.getByTestId("pay-continue")).toHaveCount(0);
  expect((await page.goto("/pembayaran?order_id=TIDAK-ADA-1"))?.status()).toBe(404);
  expect((await page.goto("/pembayaran?order_id=%3Cscript%3E"))?.status()).toBe(404);
  await page.goto("/en/payment?order_id=NM-PAID-0001");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Payment status");
});

test("dashboard: tautan ubah dan bayar", async ({ page }) => {
  await login(page);
  const t = page.getByTestId("my-invitations");
  await expect(t.getByRole("link", { name: "Bayar" })).toHaveAttribute("href", "/pembayaran?order_id=NM-ORDER-2222");
  await expect(t.getByRole("link", { name: "Ubah" }).first()).toHaveAttribute("href", /\/editor\?id=/);
});

test("halaman privat yang tidak ada mengembalikan HTTP 404 sungguhan (tanpa soft-404 dari loading.tsx)", async ({ page, request }) => {
  await login(page);
  const r = await page.request.get("/editor?id=99999999-9999-4999-8999-999999999999");
  expect(r.status()).toBe(404);
  expect((await request.get("/pembayaran?order_id=NM-PAID-0001", { maxRedirects: 0 })).status()).toBe(307);
});

test("pelanggan biasa membuka /staff (dan /admin lama) -> HTTP 404 (keberadaan admin tidak dikonfirmasi)", async ({ page }) => {
  await login(page);
  expect((await page.goto("/staff"))?.status()).toBe(404);
  expect((await page.goto("/staff/keamanan"))?.status()).toBe(404);
  expect((await page.goto("/admin"))?.status()).toBe(404);
  expect((await page.goto("/en/admin"))?.status()).toBe(404);
});

test("Signature: tautan editor 3D lanjutan; tanpa sesi -> login, dengan sesi -> editor vanilla", async ({ page }) => {
  const anon = await page.request.get("/editor-3d?id=33333333-3333-4333-8333-333333333333", { maxRedirects: 0 });
  expect(anon.status()).toBe(307);
  expect(anon.headers()["location"]).toBe(`/login?next=${encodeURIComponent("/editor-3d?id=33333333-3333-4333-8333-333333333333")}`);
  await login(page);
  await page.goto("/editor?id=33333333-3333-4333-8333-333333333333");
  await expect(page.getByTestId("editor-3d")).toHaveAttribute("href", "/editor-3d?id=33333333-3333-4333-8333-333333333333");
  const r = await page.request.get("/editor-3d?id=33333333-3333-4333-8333-333333333333");
  expect(r.status()).toBe(200);
  expect(await r.text()).toContain('data-page="editor"');
});

