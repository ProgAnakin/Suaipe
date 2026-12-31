import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import { MockBackend, seedTables, type Row } from "./support/mock-backend";
import { boot, T } from "./support/kiosk";
import { choose, openPlace, sampleSessions, signInAs } from "./support/staff";

// What the staff screens SAY against what the database HAS: a save that was refused is not shown as done, what belongs to one store never
// reaches another, and the numbers are those of the filter on screen. Every case here was a real defect (docs/qa/REVISAO-14-AGENTES.md).

test.use({ serviceWorkers: "block", viewport: { width: 1194, height: 834 } });
test.describe.configure({ timeout: T(45_000) });

const SETTINGS = "/rest/v1/product_settings", PRODUCTS = "/rest/v1/custom_products", HIDDEN = "/rest/v1/product_global_status";
const AURAE = "Aurae Pulse Pro", aurae = "aurae-pulse-pro";
const REFUSED = { kind: "status", status: 403, body: { code: "42501", message: "new row violates row-level security policy" } } as const;
const PHOTO = { name: "p.jpg", mimeType: "image/jpeg", buffer: fs.readFileSync("docs/design/vitrine/approved.jpg") };

const setting = (product_id: string, store_id: string, over: Row = {}): Row =>
  ({ product_id, store_id, active: true, price_override: null, image_url: null, video_url: null, discount_percent: 5, updated_at: new Date().toISOString(), ...over });
const backendWith = (over: Record<string, Row[]> = {}) => new MockBackend({ ...seedTables(), ...over });
const row = (b: MockBackend, id = aurae, store = "milano") => b.rows("product_settings").find((r) => r.product_id === id && r.store_id === store);
/** a product's line in the list; what is beside it (or the sheet) once it is open */
const line = (page: Page, name = AURAE) => page.locator("[data-product]").filter({ has: page.getByText(name, { exact: true }) });
const panel = (page: Page, id = aurae) => page.locator(`[data-panel="${id}"]`);
const inQuiz = (page: Page, name = AURAE) => line(page, name).getByRole("switch");
const bar = (page: Page) => page.getByRole("region", { name: "Selected products" });
const more = (page: Page, item: string) => choose(page, "More about these products", item);

async function openCatalog(page: Page, b: MockBackend, role: "manager" | "consulente_responsabile" = "manager") {
  await signInAs(page, b, role, "milano");
  await boot(page, { backend: b, storeId: "milano", path: "/manager" });
  await expect(line(page)).toBeVisible({ timeout: T(20_000) });
}
const openProduct = async (page: Page, name = AURAE) => { await line(page, name).locator(".s-open").click(); };
async function openGlobal(page: Page, b: MockBackend) {
  await openCatalog(page, b);
  await go(page, "All stores");
  await expect(page.getByText("The catalogue every store starts from.")).toBeVisible();
  await expect(line(page)).toBeVisible();
}
const go = (page: Page, to: string) => choose(page, /choose the store$/, to);
const chosenDiscount = (page: Page) => panel(page).getByRole("group", { name: "Code discount" }).locator("[aria-pressed=true]");

test.describe("a store's catalogue", () => {
  test("a refused save is never shown as done: discount, price, video, FAQ, photo, its removal", async ({ page }) => {
    const b = backendWith({ product_settings: [setting(aurae, "milano", { image_url: "https://placeholder.supabase.co/x.jpg" })] });
    await openCatalog(page, b);
    b.fail(SETTINGS, REFUSED, { method: "POST" });
    const sent = () => b.calls(SETTINGS, "POST").length;
    await openProduct(page);
    const c = panel(page);

    await c.getByRole("button", { name: "10%" }).click();
    await expect.poll(sent).toBe(1);
    await expect(chosenDiscount(page)).toHaveText("5%");
    await expect(page.getByText(/Not saved/).first()).toBeVisible();

    await c.getByRole("button", { name: /^Price of/ }).click();
    const price = c.getByPlaceholder("€0,00");
    await price.fill("€59,00"); await price.press("Enter");
    await expect.poll(sent).toBe(2);
    await expect(price).toHaveValue("€59,00");
    await price.press("Escape");
    await expect(c.getByRole("button", { name: /^Price of/ })).toHaveText("€89,00");

    await c.getByRole("button", { name: /^Video/ }).click();
    const video = c.getByPlaceholder(/youtube\.com\/watch/);
    await video.fill("https://youtu.be/abc"); await video.press("Enter");
    await expect.poll(sent).toBe(3);
    await expect(video).toHaveValue("https://youtu.be/abc");
    await video.press("Escape");

    await c.getByRole("button", { name: /Questions in the e-mail/ }).click();
    const faq = page.getByRole("dialog", { name: "E-mail questions" });
    await faq.getByLabel("Question 1").fill("Mine?");
    await faq.getByRole("button", { name: "Save" }).click();
    await expect.poll(sent).toBe(4);
    await expect(faq.getByLabel("Question 1")).toHaveValue("Mine?");
    await faq.getByRole("button", { name: "Cancel" }).click(); // what was typed is not thrown away without a question
    const leave = page.getByRole("alertdialog");
    await leave.getByRole("button", { name: "Stay" }).click();
    await expect(faq.getByLabel("Question 1")).toHaveValue("Mine?");
    await faq.getByRole("button", { name: "Cancel" }).click();
    await leave.getByRole("button", { name: "Leave" }).click();
    await expect(faq).toHaveCount(0);

    const ownPhoto = c.getByRole("button", { name: "Back to the catalogue's photo" });
    await ownPhoto.click();
    await expect.poll(sent).toBe(5);
    await expect(ownPhoto).toBeEnabled();

    await openProduct(page, "Brevia GoPress");
    // Playwright's WebKit cannot open a blob: picture while requests are intercepted (Safari can): here it is given as data:
    await page.evaluate((b64) => { URL.createObjectURL = () => `data:image/jpeg;base64,${b64}`; }, PHOTO.buffer.toString("base64"));
    const file = page.locator('input[type=file][accept="image/*"]');
    await file.setInputFiles(PHOTO);
    await expect.poll(sent, { timeout: T(9_000) }).toBe(6);
    await expect(page.getByText("Image uploaded.")).toHaveCount(0);
    await expect(file).toBeEnabled();
  });

  test("the switch goes back when the save is refused; while it is asked, nothing says it is done", async ({ page }) => {
    const b = backendWith();
    await openCatalog(page, b);
    b.fail(SETTINGS, REFUSED, { method: "POST" });
    await inQuiz(page).click();
    await expect.poll(() => b.calls(SETTINGS, "POST").length).toBe(1);
    await expect(inQuiz(page)).toBeChecked();
    await expect(page.getByText("Nothing was saved")).toBeVisible();
    await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
  });

  test("another store: no Undo, no selection, no late or failed answer of the one before", async ({ page }) => {
    const b = backendWith({ product_settings: [setting(aurae, "milano", { active: false, price_override: "€11,00" })] });
    await openCatalog(page, b);
    await inQuiz(page).click();
    await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
    await page.getByRole("button", { name: "Select", exact: true }).click();
    await bar(page).getByRole("button", { name: /^Select all/ }).click();
    await bar(page).getByRole("button", { name: "Pause" }).click();
    await expect(page.getByText(/^Pause \d+ products in Milano\?$/)).toBeVisible();

    b.fail(SETTINGS, { kind: "status", status: 500 }, { method: "GET", times: 1 });
    await go(page, "Lisboa");
    await expect(page.getByText(/could not be loaded/)).toBeVisible();
    await expect(page.getByText("€11,00")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
    await expect(bar(page)).toHaveCount(0);

    b.fail(SETTINGS, { kind: "delay", ms: 1_200 }, { method: "GET", times: 1 });
    await go(page, "Dublino");
    await go(page, "Milano");
    await page.waitForTimeout(1_800);
    await expect(line(page)).toContainText("€11,00");
    expect(row(b, aurae, "lisboa")).toBeUndefined();
  });

  test("a bulk action does not reach the products that a search has hidden", async ({ page }) => {
    const b = backendWith();
    await openCatalog(page, b);
    await page.getByRole("button", { name: "Select", exact: true }).click();
    await bar(page).getByRole("button", { name: /^Select all/ }).click();
    await page.getByPlaceholder("Search products").fill("Aurae");
    await expect(page.getByText("1 selected")).toBeVisible();
    await bar(page).getByRole("button", { name: "Pause" }).click();
    await bar(page).getByRole("button", { name: "Cancel" }).click(); // Cancel writes nothing and keeps what was chosen
    await expect(page.getByText("1 selected")).toBeVisible();
    expect(b.calls(SETTINGS, "POST")).toHaveLength(0);
    await bar(page).getByRole("button", { name: "Pause" }).click();
    await bar(page).getByRole("button", { name: "Pause 1" }).click();
    await expect.poll(() => b.rows("product_settings").filter((r) => r.active === false).map((r) => r.product_id)).toEqual([aurae]);
  });

  test("the price file: exports this store's prices, changes only what differs, says what it refused", async ({ page }) => {
    const b = backendWith({ product_settings: [setting(aurae, "milano", { price_override: "€59,00" })] });
    await openCatalog(page, b);
    const [file] = await Promise.all([page.waitForEvent("download"), more(page, "Download the price list")]);
    const text = fs.readFileSync((await file.path())!, "utf8");
    expect(text).toContain("€59,00");

    const upload = (body: string) => page.getByLabel("Price list file").setInputFiles({ name: "p.csv", mimeType: "text/csv", buffer: Buffer.from(body) });
    await upload(text); // unchanged
    await expect(page.getByText(/differs from the current/)).toBeVisible();

    await upload("product_id;price\naurae-pulse-pro;abc\nbrevia-gopress;99\nbrevia-gopress;98\nghost;€1");
    await expect(page.getByRole("dialog", { name: "Prices for Milano" })).toBeVisible();
    await expect(page.getByText(/3 lines ignored/)).toBeVisible();
    await page.getByRole("button", { name: "Save 1" }).click();
    await expect.poll(() => row(b, "brevia-gopress")?.price_override).toBe("€99");
    expect(row(b)!.price_override).toBe("€59,00");
    expect(b.rows("product_settings")).toHaveLength(2);
  });

  test("Send to store replaces what is customised here and leaves the rest of the other store alone", async ({ page }) => {
    const b = backendWith({ product_settings: [
      setting(aurae, "milano", { price_override: "€70,00" }),
      setting(aurae, "lisboa", { price_override: "€95,00", discount_percent: 10, image_url: "https://placeholder.supabase.co/lis.jpg", faq_q1: "Q", faq_a1: "A", active: false }),
    ] });
    await openCatalog(page, b);
    const send = async () => {
      if (!await bar(page).count()) {
        await page.getByRole("button", { name: "Select", exact: true }).click();
        await line(page).getByRole("checkbox").click();
      }
      await bar(page).getByRole("button", { name: /Send to a store/ }).click();
      await page.getByRole("dialog").getByRole("radio", { name: "Lisboa" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Send" }).click();
    };
    b.fail(SETTINGS, { kind: "status", status: 500 }, { method: "GET", times: 1 });
    await send();
    await expect(page.getByText(/nothing was sent/)).toBeVisible();
    expect(row(b, aurae, "lisboa")!.price_override).toBe("€95,00");
    await send();
    await expect(page.getByText(/1 product sent to/)).toBeVisible();
    expect(row(b, aurae, "lisboa")).toMatchObject({ price_override: "€70,00", discount_percent: 10, image_url: "https://placeholder.supabase.co/lis.jpg", faq_q1: "Q", active: true });
  });

  test("the history gets its entry", async ({ page }) => {
    const b = backendWith();
    await openCatalog(page, b);
    await page.context().route(/\/auth\/v1\/user/, (r) => r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, contentType: "application/json",
      body: JSON.stringify({ id: "11111111-1111-4111-8111-111111111111", email: "manager@example.com", aud: "authenticated" }) }));
    await inQuiz(page).click();
    await expect.poll(() => b.rows("manager_audit_log").length).toBe(1);
    expect(b.rows("manager_audit_log")[0]).toMatchObject({ product_id: aurae, store_id: "milano", old_active: true, new_active: false });
  });

  test("a product hidden everywhere says so, and a store with nothing active is warned", async ({ page }) => {
    const b = backendWith({ product_global_status: [{ product_id: aurae, hidden: true }] });
    await openCatalog(page, b);
    await expect(page.getByRole("region", { name: "Hidden in all stores" }).locator(`[data-product="${aurae}"]`)).toBeVisible();
    await expect(inQuiz(page)).toHaveCount(0); // a store cannot bring it back
    await expect(page.getByText("9 of 10")).toBeVisible();
    await page.getByRole("button", { name: "Select", exact: true }).click();
    await bar(page).getByRole("button", { name: /^Select all/ }).click();
    await bar(page).getByRole("button", { name: "Pause" }).click();
    await bar(page).getByRole("button", { name: /^Pause \d+$/ }).click();
    await expect(page.getByText("No product is active in this store.")).toBeVisible({ timeout: T(10_000) });
  });

  test("a store responsible is not offered what the database refuses them", async ({ page }) => {
    await openCatalog(page, backendWith(), "consulente_responsabile");
    await expect(page.getByRole("button", { name: /choose the store/ })).toHaveCount(0);
    await openProduct(page);
    await expect(panel(page).getByRole("button", { name: /^Video/ })).toBeVisible();
    await expect(panel(page).getByRole("button", { name: /Change photo|Edit name/ })).toHaveCount(0);
    await expect(page.locator('input[accept="image/*"]')).toHaveCount(0);
    await page.getByRole("button", { name: "More about these products" }).click();
    await expect(page.getByRole("menuitem", { name: "Refresh" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: /Add a product/ })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Select", exact: true }).click();
    await line(page).getByRole("checkbox").click();
    await expect(bar(page).getByRole("button", { name: "Activate", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Send to a store/ })).toHaveCount(0);
  });
});

test.describe("the global catalogue", () => {
  test("hide, archive and a failed read are never shown as done or as empty", async ({ page }) => {
    const b = backendWith();
    await openGlobal(page, b);
    b.fail(HIDDEN, REFUSED, { method: "POST" }).fail(PRODUCTS, REFUSED, { method: "PATCH" });
    const shown = line(page).getByRole("switch"), sure = page.getByRole("alertdialog");
    await shown.click();
    await expect(sure).toContainText("in all stores");
    await sure.getByRole("button", { name: "Cancel" }).click();
    expect(b.calls(HIDDEN, "POST")).toHaveLength(0);
    await shown.click();
    await sure.getByRole("button", { name: "Hide" }).click();
    await expect(page.getByText(/NOT hidden/)).toBeVisible();
    await expect(shown).toBeChecked();
    await openProduct(page);
    await page.getByRole("button", { name: "Archive this product" }).click();
    await sure.getByRole("button", { name: "Cancel" }).click();
    expect(b.calls(PRODUCTS, "PATCH")).toHaveLength(0);
    await page.getByRole("button", { name: "Archive this product" }).click();
    await sure.getByRole("button", { name: /^Archive/ }).click();
    await expect(page.getByText(/NOT archived/)).toBeVisible();
    await expect(page.getByText("Product archived.")).toHaveCount(0);
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    b.clearFaults();
    b.fail(PRODUCTS, { kind: "status", status: 500 }, { method: "GET" });
    await choose(page, "More about the catalogue", "Refresh");
    await expect(page.getByText(/could not be loaded/)).toBeVisible({ timeout: T(15_000) });
    await expect(page.getByText("The catalogue is empty")).toHaveCount(0);
  });

  test("deleting for good asks, names what goes, and says how many really went", async ({ page }) => {
    const b = backendWith();
    await openGlobal(page, b);
    await page.getByRole("button", { name: "Select", exact: true }).click();
    await line(page).getByRole("checkbox").click();
    const remove = bar(page).getByRole("button", { name: "Delete for good" }), sure = page.getByRole("alertdialog");
    await remove.click();
    await expect(sure).toContainText(AURAE);
    await sure.getByRole("button", { name: "Cancel" }).click();
    expect(b.calls(PRODUCTS, "DELETE")).toHaveLength(0);
    // the way Row-Level Security refuses a DELETE: no error, no row
    b.fail(PRODUCTS, { kind: "status", status: 200, body: [] }, { method: "DELETE" });
    await remove.click();
    await sure.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("Nothing was deleted. Try again.")).toBeVisible();
    await expect(line(page)).toBeVisible();
    await expect(page.getByText(/permanently deleted/)).toHaveCount(0);
  });

  test("an edit saves only what was changed: a colleague's price and archiving survive it", async ({ page }) => {
    const b = backendWith();
    await openGlobal(page, b);
    await openProduct(page);
    await expect(page.getByRole("dialog", { name: "Edit product" })).toBeVisible();
    Object.assign(b.rows("custom_products").find((r) => r.id === aurae)!, { price: "€120,00", status: "archived" });
    await page.getByLabel("Description").fill("A new description.");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved for every store.")).toBeVisible();
    expect(b.rows("custom_products").find((r) => r.id === aurae)).toMatchObject({ description: "A new description.", price: "€120,00", status: "archived" });
  });
});

test.describe("/stats", () => {
  const openStats = async (page: Page, b: MockBackend, query = "") => {
    await signInAs(page, b, "manager");
    await boot(page, { backend: b, storeId: "milano", path: `/stats${query}` });
    await expect(total(page)).toBeVisible({ timeout: T(20_000) });
  };
  const total = (page: Page) => page.locator(".s-answer .s-big");
  const since = (rows: Row[], days: number) => {
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - days);
    return String(rows.filter((r) => Date.parse(r.created_at) >= start.getTime()).length);
  };

  test("Today / 7 days / 30 days show that period, both ends of it", async ({ page }) => {
    const rows = sampleSessions(200, { days: 100 });
    const b = backendWith({ quiz_sessions: rows });
    await openStats(page, b); // an address without dates: the last 7 days
    await expect(total(page)).toHaveText(since(rows, 6));
    await expect(page.getByRole("button", { name: "Last 7 days: choose the days" })).toBeVisible();
    for (const [label, days] of [["Last 30 days", 29], ["Last 7 days", 6]] as const) {
      await choose(page, /choose the days$/, label);
      await expect(total(page)).toHaveText(since(rows, days));
      expect(new URL(page.url()).searchParams.get("from")).not.toBeNull();
      expect(new URL(page.url()).searchParams.get("to")).not.toBeNull();
    }
    await choose(page, /choose the days$/, "All time");
    await expect(total(page)).toHaveText("200");
    await page.reload(); // the address remembers it
    await expect(total(page)).toHaveText("200", { timeout: T(20_000) });
    await choose(page, /choose the days$/, /Choose the days/);
    await page.getByLabel("From", { exact: true }).fill("2026-02-02");
    await expect.poll(() => new URL(page.url()).searchParams.get("from")).toBe("2026-02-02"); // the dates live in the address
    await page.getByLabel("To", { exact: true }).fill("2026-02-01");
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByText("The end date is before the start date")).toBeVisible();
    await expect(total(page)).toHaveCount(0);
  });

  test("Export asks first, says of what, and Cancel writes no file; the list of people goes back to the numbers", async ({ page }) => {
    const b = backendWith({ quiz_sessions: sampleSessions(60, { days: 5 }) });
    await openStats(page, b, "?store=milano");
    let files = 0;
    page.on("download", () => { files++; });
    await page.getByRole("button", { name: "Export" }).click();
    const sure = page.getByRole("alertdialog");
    await expect(sure).toContainText("Last 7 days, Milano");
    await expect(sure).toContainText("GDPR");
    await sure.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "See all 30" }).click();
    await page.getByRole("searchbox").fill("lead40@");
    await expect(page.getByText("lead40@example.com")).toBeVisible();
    await expect(page.locator(".s-signup")).toHaveCount(1);
    expect(files).toBe(0);
    await page.goBack();
    await expect(total(page)).toHaveText("30");
    const [file] = await Promise.all([page.waitForEvent("download"), (async () => { await page.getByRole("button", { name: "Export" }).click(); await sure.getByRole("button", { name: "Export" }).click(); })()]);
    expect(fs.readFileSync((await file.path())!, "utf8").trim().split("\r\n")).toHaveLength(31);
  });

  test("a store responsible sees their store, whatever the address says", async ({ page }) => {
    const b = backendWith({ quiz_sessions: sampleSessions(60, { days: 5 }) });
    await signInAs(page, b, "consulente_responsabile", "milano");
    await boot(page, { backend: b, storeId: "milano", path: "/stats?store=lisboa" });
    await expect(total(page)).toHaveText("30", { timeout: T(20_000) });
    await expect(page.getByRole("button", { name: /choose the store/ })).toHaveCount(0);
    for (const r of b.calls("/rest/v1/quiz_sessions", "GET")) expect(r.query).toContain("store_id=eq.milano");
  });

  test("a store that cannot be read shows no other store's numbers, and exports none", async ({ page }) => {
    const b = backendWith({ quiz_sessions: sampleSessions(60) });
    await openStats(page, b, "?store=milano");
    b.fail("/rest/v1/quiz_sessions", { kind: "status", status: 500 }, { method: "GET" });
    await choose(page, "Milano: choose the store", "Lisboa");
    await expect(page.getByText(/Unable to load data/)).toBeVisible({ timeout: T(20_000) });
    await expect(page.locator(".s-big, .s-answer, .s-cells")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Export|CSV|See all/ })).toHaveCount(0);
  });

  test("a failed sign-in is recorded: without it the lock never counts", async ({ page }) => {
    const b = backendWith();
    b.rpc.set("check_login_rate_limit", () => ({ locked: false, locked_seconds: 0 }));
    b.rpc.set("record_login_attempt", () => null);
    b.fail("/auth/v1/token", { kind: "status", status: 400, body: { error: "invalid_grant", error_description: "Invalid login credentials" } });
    await boot(page, { backend: b, storeId: "milano", path: "/stats" });
    await page.getByLabel("E-mail").fill("manager@example.com");
    await page.getByLabel("Password", { exact: true }).fill("wrong");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("E-mail or password is not right.")).toBeVisible({ timeout: T(15_000) });
    expect(b.calls("record_login_attempt", "POST")).toHaveLength(1);
  });
});

test.describe("who may work here", () => {
  for (const [who, answer] of [["a consulente", [{ role: "consulente", store_id: null }]], ["an account without a role", []]] as const) {
    test(`${who} gets no dashboard whose every save would touch nothing`, async ({ page }) => {
      const b = backendWith();
      await signInAs(page, b, "consulente");
      b.rpc.set("get_my_store_role", () => answer as unknown as Row[]);
      await boot(page, { backend: b, storeId: "milano", path: "/manager" });
      await expect(page.getByRole("heading", { name: "No access" })).toBeVisible({ timeout: T(20_000) });
      await expect(page.getByRole("navigation", { name: "Places" })).toHaveCount(0);
      expect(b.calls("product_settings")).toHaveLength(0);
    });
  }

  test("no answer about the role is a connection problem, not a refusal — and not a manager's screen", async ({ page }) => {
    const b = backendWith();
    await signInAs(page, b, "consulente_responsabile", "milano");
    b.fail("/rpc/get_my_store_role", { kind: "status", status: 503 }, { times: 1 });
    await boot(page, { backend: b, storeId: "lisboa", path: "/manager" });
    await expect(page.getByRole("heading", { name: "Connection problem" })).toBeVisible({ timeout: T(20_000) });
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(line(page)).toBeVisible({ timeout: T(20_000) });
    await expect(page.getByRole("navigation", { name: "Places" }).first().getByRole("button", { name: "More" })).toHaveCount(0);
  });
});

test.describe("sessions and codes", () => {
  const open = async (page: Page, b: MockBackend) => {
    await openCatalog(page, b);
    await openPlace(page, "Customers");
  };
  const find = (page: Page) => page.getByRole("searchbox", { name: "Code, name or e-mail" });

  test("finds a lead by full name, in any order", async ({ page }) => {
    const b = backendWith({ quiz_sessions: sampleSessions(60) });
    b.rows("quiz_sessions")[45].nome = "Anna"; b.rows("quiz_sessions")[45].cognome = "Verdi";
    await open(page, b);
    await find(page).fill("verdi  anna");
    const found = page.locator("main .s-day .s-row");
    await expect(found.filter({ hasText: "Anna Verdi" })).toBeVisible();
    await expect(found).toHaveCount(1);
    await expect(page.getByRole("region", { name: "Code" })).toContainText("Anna Verdi"); // the only one found opens by itself
  });

  test("a slow old search never replaces the newer one", async ({ page }) => {
    const b = backendWith({ quiz_sessions: sampleSessions(60) });
    await open(page, b);
    const listed = (name: string) => page.locator("main .s-day .s-row").filter({ hasText: name });
    await expect(listed("Name1 Surname1")).toBeVisible();
    b.fail("/rest/v1/quiz_sessions", { kind: "delay", ms: 2_500 }, { times: 1 });
    await find(page).fill("lead3");
    await page.waitForTimeout(500);
    await find(page).fill("lead41@");
    await expect(listed("Name41 Surname41")).toBeVisible();
    await page.waitForTimeout(2_600);
    await expect(listed("Name41 Surname41")).toBeVisible();
    await expect(listed("Name31 Surname31")).toHaveCount(0);
  });

  test("a code used elsewhere is refused in plain words; a failed read is not \"No sign-ups\"", async ({ page }) => {
    const b = backendWith({ quiz_sessions: sampleSessions(30) });
    b.rpc.set("mark_code_redeemed", () => 0 as unknown as Row[]);
    await open(page, b);
    await page.getByRole("button", { name: /Name1 Surname1/ }).click();
    await expect(page.getByRole("region", { name: "Code" }).getByRole("status")).toContainText("Valid");
    // meanwhile the other till accepted it
    Object.assign(b.rows("quiz_sessions")[1], { code_redeemed: true, code_redeemed_at: new Date().toISOString() });
    await page.getByRole("button", { name: "Mark as used" }).click();
    await expect(page.getByText("This code had already been used. Do not accept it again.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Code" }).getByRole("status")).toContainText("Already used");
    await expect(page.getByRole("button", { name: "Mark as used" })).toHaveCount(0);
    b.fail("/rest/v1/quiz_sessions", { kind: "status", status: 500 });
    await choose(page, "More about the customers", "Refresh");
    await expect(page.getByText(/could not be read just now/)).toBeVisible();
    await expect(page.getByText(/No sign-ups yet|Nobody/)).toHaveCount(0);
    await expect(page.locator("main .s-day .s-row").filter({ hasText: "Name2 Surname2" })).toBeVisible(); // what was on screen stays
  });

  test("deleting the old ones from the last page leads back to one that exists", async ({ page }) => {
    const b = backendWith({ quiz_sessions: sampleSessions(130, { days: 40 }) });
    b.rpc.set("purge_sessions_older_than", () => {
      const keep = b.rows("quiz_sessions").filter((r) => Date.now() - Date.parse(String(r.created_at)) < 7 * 86_400_000);
      const n = b.rows("quiz_sessions").length - keep.length;
      b.tables.quiz_sessions = keep;
      return n as unknown as Row[];
    });
    await open(page, b);
    for (let i = 2; i <= 7; i++) { await page.getByRole("button", { name: "Next page" }).click(); await expect(page.getByText(`${(i - 1) * 20 + 1}–${Math.min(i * 20, 130)} of 130`)).toBeVisible(); }
    await choose(page, "More about the customers", /Delete old sign-ups/);
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText(/sign-ups deleted/)).toBeVisible();
    await expect(page.locator("main .s-day .s-row").first()).toBeVisible();
  });
});

test.describe("the e-mail", () => {
  const MAIL = "/rest/v1/email_template";
  const stored: Row = { language: "it", sender_name: "Shop A", subject_template: "Ciao {{nome}}", header_title: "Ecco, <strong>{{nome}}</strong>", header_subtitle: "Sub", footer_store_name: "Team A" };
  const open = async (page: Page, b: MockBackend) => {
    await openCatalog(page, b);
    await openPlace(page, "E-mail");
    await expect(page.getByRole("heading", { name: "E-mail", exact: true })).toBeVisible();
  };
  const field = (page: Page, name: string) => page.locator(`[name=${name}]`);
  const save = (page: Page) => page.getByRole("region", { name: "Changes not saved" }).getByRole("button", { name: "Save" });

  test("an emptied subject goes back to the standard one; the preview fills the variables in the title too", async ({ page }) => {
    const b = backendWith({ email_template: [{ ...stored }] });
    await open(page, b);
    await expect(field(page, "subject_template")).toHaveValue("Ciao {{nome}}");
    await expect(page.frameLocator("iframe").getByText("Ecco, Marco")).toBeVisible();
    await field(page, "subject_template").fill("  ");
    await save(page).click();
    await expect(page.getByText(/Saved: Italian/)).toBeVisible();
    expect(b.rows("email_template")[0].subject_template).toMatch(/^\{\{nome\}\}, il tuo match/);
    await expect(save(page)).toHaveCount(0);
  });

  test("the preview is the real e-mail, in the language chosen; the store's own word is written there and saved", async ({ page }) => {
    const b = backendWith({ email_template: [{ ...stored, note: "" }, { ...stored, language: "fr", note: "" }] });
    await open(page, b);
    const mail = page.frameLocator("iframe");
    await expect(mail.getByText("Come usare il codice")).toBeVisible();
    await page.getByRole("button", { name: /^French/ }).click();
    await expect(mail.getByRole("heading", { name: /^Bonjour Marco,/ })).toBeVisible();
    await expect(mail.locator(".f-note")).toHaveCount(0);
    await field(page, "note").fill("Ouvert jusqu'à 20 h\n<img src=x onerror=alert(1)>");
    await expect(mail.locator(".f-note")).toContainText("<img src=x"); // text, not markup
    await expect(mail.getByRole("img", { name: "Suaipe" })).toBeVisible();
    await save(page).click();
    await expect(page.getByText(/Saved: French/)).toBeVisible();
    expect(b.rows("email_template").map((r) => r.note)).toEqual(["", "Ouvert jusqu'à 20 h\n<img src=x onerror=alert(1)>"]);
  });

  test("a database that has no place for the store's word yet: no such field, and the rest is saved", async ({ page }) => {
    const b = backendWith({ email_template: [{ ...stored }] });
    await open(page, b);
    await field(page, "sender_name").fill("Shop B");
    await expect(field(page, "note")).toHaveCount(0);
    await save(page).click();
    await expect(page.getByText(/Saved: Italian/)).toBeVisible();
    expect(b.rows("email_template")[0]).toMatchObject({ sender_name: "Shop B" });
    expect(b.rows("email_template")[0]).not.toHaveProperty("note");
  });

  test("a language without a row, or templates that could not be read, are never \"saved\"", async ({ page }) => {
    const b = backendWith({ email_template: [{ ...stored }] });
    await open(page, b);
    await page.getByRole("button", { name: /^English/ }).click();
    await field(page, "subject_template").fill("Hello {{nome}}");
    await save(page).click();
    await expect(page.getByText(/Nothing was saved for English/)).toBeVisible();
    await expect(page.getByText(/Saved: /)).toHaveCount(0);
    await expect(field(page, "subject_template")).toHaveValue("Hello {{nome}}");

    // going away with text not saved asks first
    const sure = page.getByRole("alertdialog");
    await openPlace(page, "Staff");
    await sure.getByRole("button", { name: "Stay" }).click();
    await expect(field(page, "subject_template")).toHaveValue("Hello {{nome}}");
    b.fail(MAIL, { kind: "status", status: 500 }, { times: 1 });
    await openPlace(page, "Staff");
    await sure.getByRole("button", { name: "Leave" }).click();
    await openPlace(page, "E-mail");
    await expect(page.getByText(/could not be read/)).toBeVisible();
    await field(page, "subject_template").fill("Over it");
    await expect(save(page)).toBeDisabled();
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(field(page, "subject_template")).toHaveValue("Ciao {{nome}}");
  });
});

test.describe("quiz cards", () => {
  const CARDS = "/rest/v1/quiz_cards";
  const open = async (page: Page, b: MockBackend) => {
    await openCatalog(page, b);
    await openPlace(page, "Quiz questions");
    await expect(asked(page)).toHaveText("8 of 8");
  };
  const asked = (page: Page) => page.getByRole("region", { name: "In the quiz", exact: true }).locator("h2 span");
  const first = (page: Page) => page.locator("[data-card]").first();

  test("hiding a card that was not hidden is not shown as done, one by one or together, and leaves no history", async ({ page }) => {
    const b = backendWith();
    await open(page, b);
    b.fail(CARDS, REFUSED, { method: "PATCH" });
    await first(page).getByRole("switch").click();
    await expect(page.getByText(/^Not saved/).first()).toBeVisible();
    await expect(asked(page)).toHaveText("8 of 8");
    // …and the way Row-Level Security really refuses an UPDATE: no error, no row
    b.clearFaults();
    b.fail(CARDS, { kind: "status", status: 200, body: [] }, { method: "PATCH" });
    const tried = b.calls(CARDS, "PATCH").length;
    await first(page).getByRole("switch").click();
    await expect.poll(() => b.calls(CARDS, "PATCH").length).toBeGreaterThan(tried);
    await page.waitForTimeout(500);
    await expect(asked(page)).toHaveText("8 of 8");
    await page.getByRole("button", { name: "Select or reorder" }).click();
    for (const box of await page.getByRole("checkbox").all()) await box.click();
    await page.getByRole("button", { name: "Take out" }).click();
    await page.waitForTimeout(800);
    await expect(page.getByText(/taken out of the quiz/)).toHaveCount(0);
    await expect(asked(page)).toHaveText("8 of 8");
    expect(b.calls("manager_audit_log", "POST")).toHaveLength(0);
  });

  test("an edit of a card that a colleague deleted keeps the text and says so", async ({ page }) => {
    const b = backendWith();
    await open(page, b);
    await first(page).locator(".s-open").click();
    const sheet = page.getByRole("dialog", { name: "Question" });
    await sheet.getByLabel("Italian").fill("La mia domanda?");
    b.tables.quiz_cards = b.rows("quiz_cards").slice(1);
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText(/no longer exists/)).toBeVisible();
    await expect(sheet.getByLabel("Italian")).toHaveValue("La mia domanda?");
  });

  test("deleting a question asks first: Cancel deletes nothing", async ({ page }) => {
    const b = backendWith();
    await open(page, b);
    await first(page).locator(".s-open").click();
    await page.getByRole("button", { name: "Delete this question" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("dialog", { name: "Question" })).toBeVisible();
    expect(b.calls(CARDS, "DELETE")).toHaveLength(0);
  });
});

test.describe("the consultants' guides", () => {
  const GUIDES = "/rest/v1/product_guides";
  const guide = (product_id: string, description_it: string): Row => ({ product_id, product_name: product_id, description_it, description_en: "", insight_1_it: "", insight_1_en: "", insight_2_it: "", insight_2_en: "", manager_advice_it: "", manager_advice_en: "", video_url: "" });
  const open = async (page: Page, b: MockBackend) => {
    await openCatalog(page, b);
    await openPlace(page, "Guides");
    await expect(page.getByRole("heading", { level: 1, name: "Guides" })).toBeVisible(); // Products lists the same names
  };
  const about = (page: Page) => page.getByLabel("About the product");
  const pick = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(name) }).first();

  test("a guide that could not be read is not opened empty: saving would wipe it", async ({ page }) => {
    const b = backendWith({ product_guides: [guide(aurae, "WRITTEN BY HAND")] });
    await open(page, b);
    await expect(pick(page, AURAE)).toBeVisible();
    b.fail(GUIDES, { kind: "status", status: 500 }, { times: 1 });
    await pick(page, AURAE).click();
    await expect(page.getByText(/could not be loaded/)).toBeVisible();
    await expect(page.locator("textarea")).toHaveCount(0);
    await pick(page, AURAE).click();
    await expect(about(page)).toHaveValue("WRITTEN BY HAND");
  });

  test("a slow answer never puts one product's text in another's guide; leaving asks about unsaved text", async ({ page }) => {
    const b = backendWith({ product_guides: [guide(aurae, "AURAE TEXT"), guide("lunaring-halo", "LUNARING TEXT")] });
    await open(page, b);
    await expect(pick(page, AURAE)).toBeVisible();
    b.fail(GUIDES, { kind: "delay", ms: 1_500 }, { times: 1 });
    await pick(page, AURAE).click();
    await page.locator("main .s-back").click();
    await pick(page, "Lunaring").click();
    await expect(about(page)).toHaveValue("LUNARING TEXT");
    await page.waitForTimeout(1_700);
    await expect(about(page)).toHaveValue("LUNARING TEXT");
    await about(page).fill("half a sentence");
    await page.locator("main .s-back").click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Stay" }).click();
    await expect(about(page)).toHaveValue("half a sentence");
  });

  test("a guide that was not deleted is not shown as gone; Cancel deletes nothing", async ({ page }) => {
    const b = backendWith({ product_guides: [guide(aurae, "AURAE TEXT")] });
    await open(page, b);
    await pick(page, AURAE).click();
    const remove = page.getByRole("button", { name: "Delete this guide" }), sure = page.getByRole("alertdialog");
    await remove.click();
    await sure.getByRole("button", { name: "Cancel" }).click();
    expect(b.calls(GUIDES, "DELETE")).toHaveLength(0);
    b.fail(GUIDES, { kind: "status", status: 200, body: [] }, { method: "DELETE" });
    await remove.click();
    await sure.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("The guide was not deleted. Try again.")).toBeVisible();
    await expect(about(page)).toHaveValue("AURAE TEXT");
  });
});

test.describe("the history", () => {
  test("names what happened, covers more than 200 changes, and a failed read is not an empty history", async ({ page }) => {
    const entry = (i: number, action: string, new_active: boolean | null): Row => ({ id: `e${i}`, created_at: new Date(Date.now() - i * 60_000).toISOString(), action, product_id: action.startsWith("quiz") ? "quiz_card:3" : aurae, old_active: null, new_active, store_id: "milano", user_id: "u", user_email: "manager@example.com" });
    const b = backendWith({ manager_audit_log: [entry(0, "quiz_card_edit", null), entry(1, "quiz_card_delete", false), ...Array.from({ length: 1_200 }, (_, i) => entry(i + 2, "product_toggle", i % 2 === 0))] });
    await openCatalog(page, b);
    b.fail("/rest/v1/manager_audit_log", { kind: "status", status: 500 }, { times: 1 });
    await openPlace(page, "History");
    await expect(page.getByText("The history could not be loaded")).toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText("Question edited")).toBeVisible();
    await expect(page.getByText("Question deleted")).toBeVisible();
    await expect(page.getByText(/^1202 changes by 1 person/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Show older changes \(1002 more\)/ })).toBeVisible();
  });
});

test.describe("coming and going", () => {
  const hasSession = (page: Page) => page.evaluate(() => sessionStorage.getItem("sb-placeholder-auth-token") !== null);

  test("Sign out works without a connection too", async ({ page }) => {
    const b = backendWith();
    await openCatalog(page, b);
    b.fail("/auth/v1/logout", { kind: "abort" });
    await choose(page, "Account", "Sign out");
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    expect(await hasSession(page)).toBe(false);
  });

  test("looking at another store does not move this device's kiosk there; \"Back to the kiosk\" opens it", async ({ page }) => {
    const b = backendWith();
    await openCatalog(page, b);
    await go(page, "Lisboa");
    await expect(page.getByRole("button", { name: "Lisboa: choose the store" })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("wb_store_id"))).toBe("milano");
    await choose(page, "Account", /Back to the kiosk/);
    await expect(page).toHaveURL(/\/$/);
  });

  test("/stats tells an account without a role so, instead of zeros", async ({ page }) => {
    const b = backendWith();
    await signInAs(page, b, "consulente");
    await boot(page, { backend: b, storeId: "milano", path: "/stats" });
    await expect(page.getByRole("heading", { name: "No access" })).toBeVisible({ timeout: T(20_000) });
  });

  test("an expired recovery link says so", async ({ page }) => {
    const b = backendWith();
    await boot(page, { backend: b, storeId: "milano", path: "/reset-password#error=access_denied&error_code=otp_expired" });
    await expect(page.getByText(/no longer valid/)).toBeVisible();
  });
});
