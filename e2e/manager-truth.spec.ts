import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import { MockBackend, seedTables, type Row } from "./support/mock-backend";
import { boot, T } from "./support/kiosk";
import { sampleSessions, signInAs } from "./support/staff";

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
const card = (page: Page, name = AURAE) => page.locator("div.overflow-hidden.rounded-2xl").filter({ has: page.getByRole("heading", { name, exact: true }) });
const line = (page: Page, name = AURAE) => page.locator("div.flex.items-center.gap-3.rounded-xl").filter({ hasText: name });

async function openCatalog(page: Page, b: MockBackend, role: "manager" | "consulente_responsabile" = "manager") {
  await signInAs(page, b, role, "milano");
  await boot(page, { backend: b, storeId: "milano", path: "/manager" });
  await expect(page.getByRole("heading", { name: AURAE })).toBeVisible({ timeout: T(20_000) });
}
async function openGlobal(page: Page, b: MockBackend) {
  await openCatalog(page, b);
  await page.getByRole("button", { name: /Management/ }).click();
  await expect(line(page)).toBeVisible();
}
const go = async (page: Page, from: string, to: RegExp) => {
  await page.getByRole("button", { name: from, exact: true }).first().click();
  await page.getByRole("button", { name: to }).click();
};
const chosenDiscount = (page: Page) => card(page).locator("button.rounded-full.bg-primary");

test.describe("a store's catalogue", () => {
  test("a refused save is never shown as done: discount, price, video, FAQ, photo, its removal", async ({ page }) => {
    const b = backendWith({ product_settings: [setting(aurae, "milano", { image_url: "https://placeholder.supabase.co/x.jpg" })] });
    await openCatalog(page, b);
    b.fail(SETTINGS, REFUSED, { method: "POST" });
    const c = card(page), sent = () => b.calls(SETTINGS, "POST").length;

    await c.getByRole("button", { name: "10%" }).click();
    await expect.poll(sent).toBe(1);
    await expect(chosenDiscount(page)).toHaveText("5%");
    await expect(page.getByText(/Not saved/).first()).toBeVisible();

    await c.getByRole("button", { name: /€89,00/ }).click();
    const price = c.getByPlaceholder("€0,00");
    await price.fill("€59,00"); await price.press("Enter");
    await expect.poll(sent).toBe(2);
    await expect(price).toBeVisible();
    await price.press("Escape");

    await c.getByRole("button", { name: /^Video/ }).click();
    const video = c.getByPlaceholder(/youtube\.com\/watch/);
    await video.fill("https://youtu.be/abc"); await video.press("Enter");
    await expect.poll(sent).toBe(3);
    await expect(video).toBeVisible();
    await video.press("Escape");

    await c.getByRole("button", { name: /FAQ/ }).click();
    await page.getByPlaceholder("Enter question 1…").fill("Mine?");
    await page.getByRole("button", { name: /Save FAQ/ }).click();
    await expect.poll(sent).toBe(4);
    await expect(page.getByPlaceholder("Enter question 1…")).toHaveValue("Mine?");
    await page.getByLabel("Close", { exact: true }).click();

    await c.getByTitle("Remove the per-store image override").click();
    await expect.poll(sent).toBe(5);
    await expect(c.getByTitle("Remove the per-store image override")).toBeVisible();

    const other = page.locator("div.overflow-hidden.rounded-2xl").filter({ has: page.getByText("Store photo") }).first();
    await other.locator("input[type=file]").setInputFiles(PHOTO);
    await expect.poll(sent, { timeout: T(9_000) }).toBe(6);
    await expect(page.getByText("Image uploaded.")).toHaveCount(0);
    await expect(other.locator("input[type=file]")).toBeEnabled();
  });

  test("another store: no Undo, no selection, no late or failed answer of the one before", async ({ page }) => {
    const b = backendWith({ product_settings: [setting(aurae, "milano", { active: false, price_override: "€11,00" })] });
    await openCatalog(page, b);
    await card(page).getByRole("button", { name: /Reactivate/ }).click();
    await expect(page.getByRole("button", { name: /Undo/ })).toBeVisible();
    await page.getByLabel(/Select all/).check();
    await page.getByRole("button", { name: "Deactivate", exact: true }).first().click();
    await expect(page.getByText(/You are about to/)).toBeVisible();

    b.fail(SETTINGS, { kind: "status", status: 500 }, { method: "GET", times: 1 });
    await go(page, "Milano", /Suaipe Lisboa/);
    await expect(page.getByText(/could not be loaded/)).toBeVisible();
    await expect(page.getByText("€11,00")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Undo/ })).toHaveCount(0);
    await expect(page.getByText(/\d+ selected|You are about to/)).toHaveCount(0);

    b.fail(SETTINGS, { kind: "delay", ms: 1_200 }, { method: "GET", times: 1 });
    await go(page, "Lisboa", /Suaipe Dublino/);
    await go(page, "Dublino", /Suaipe Milano/);
    await page.waitForTimeout(1_800);
    await expect(card(page)).toContainText("€11,00");
    expect(row(b, aurae, "lisboa")).toBeUndefined();
  });

  test("a bulk action does not reach the products that a search has hidden", async ({ page }) => {
    const b = backendWith();
    await openCatalog(page, b);
    await page.getByLabel(/Select all/).check();
    await page.getByPlaceholder("Search products…").fill("Aurae");
    await expect(page.getByText("1 selected")).toBeVisible();
    await page.getByRole("button", { name: "Deactivate", exact: true }).first().click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect.poll(() => b.rows("product_settings").filter((r) => r.active === false).map((r) => r.product_id)).toEqual([aurae]);
  });

  test("the price file: exports this store's prices, changes only what differs, says what it refused", async ({ page }) => {
    const b = backendWith({ product_settings: [setting(aurae, "milano", { price_override: "€59,00" })] });
    await openCatalog(page, b);
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /CSV Template/ }).click()]);
    const text = fs.readFileSync((await file.path())!, "utf8");
    expect(text).toContain("€59,00");

    const upload = (body: string) => page.locator('input[accept=".csv"]').setInputFiles({ name: "p.csv", mimeType: "text/csv", buffer: Buffer.from(body) });
    await upload(text); // unchanged
    await expect(page.getByText(/differs from the current/)).toBeVisible();

    await upload("product_id;price\naurae-pulse-pro;abc\nbrevia-gopress;99\nbrevia-gopress;98\nghost;€1");
    await expect(page.getByText("Confirm price update")).toBeVisible();
    await expect(page.getByText(/3 lines ignored/)).toBeVisible();
    await page.getByRole("button", { name: "Apply 1" }).click();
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
      await card(page).getByRole("checkbox").check();
      await page.getByRole("button", { name: /Send to store/ }).click();
      await page.getByRole("dialog").getByRole("button", { name: /Lisboa/ }).click();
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
    await card(page).getByRole("button", { name: /Deactivate/ }).click();
    await expect.poll(() => b.rows("manager_audit_log").length).toBe(1);
    expect(b.rows("manager_audit_log")[0]).toMatchObject({ product_id: aurae, store_id: "milano", old_active: true, new_active: false });
  });

  test("a product hidden everywhere says so, and a store with nothing active is warned", async ({ page }) => {
    const b = backendWith({ product_global_status: [{ product_id: aurae, hidden: true }] });
    await openCatalog(page, b);
    await expect(card(page).getByText("Hidden in all stores")).toBeVisible();
    await expect(page.getByText(/9 of 10 products active/)).toBeVisible();
    await page.getByLabel(/Select all/).check();
    await page.getByRole("button", { name: "Deactivate", exact: true }).first().click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText("No product is active in this store.")).toBeVisible({ timeout: T(10_000) });
  });

  test("a store responsible is not offered what the database refuses them", async ({ page }) => {
    await openCatalog(page, backendWith(), "consulente_responsabile");
    await expect(page.getByText(/Store photo|^Photo$/)).toHaveCount(0);
    await page.getByLabel(/Select all/).check();
    await expect(page.getByRole("button", { name: "Activate", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Send to store/ })).toHaveCount(0);
  });
});

test.describe("the global catalogue", () => {
  test("hide, archive and a failed read are never shown as done or as empty", async ({ page }) => {
    const b = backendWith();
    page.on("dialog", (d) => d.accept());
    await openGlobal(page, b);
    b.fail(HIDDEN, REFUSED, { method: "POST" }).fail(PRODUCTS, REFUSED, { method: "PATCH" });
    await line(page).getByTitle("Hide in all stores").click();
    await expect(page.getByText(/NOT hidden/)).toBeVisible();
    await expect(line(page).getByTitle("Hide in all stores")).toBeVisible();
    await line(page).getByTitle("Archive").click();
    await expect(page.getByText(/NOT archived/)).toBeVisible();
    await expect(page.getByText("Product archived.")).toHaveCount(0);
    b.clearFaults();
    b.fail(PRODUCTS, { kind: "status", status: 500 }, { method: "GET" });
    await page.getByRole("button", { name: /Refresh catalog/ }).click();
    await expect(page.getByText(/could not be loaded/)).toBeVisible({ timeout: T(15_000) });
    await expect(page.getByText("No custom products")).toHaveCount(0);
  });

  test("an edit saves only what was changed: a colleague's price and archiving survive it", async ({ page }) => {
    const b = backendWith();
    await openGlobal(page, b);
    await line(page).getByRole("button").nth(2).click(); // the pencil
    await expect(page.getByText("Edit product")).toBeVisible();
    Object.assign(b.rows("custom_products").find((r) => r.id === aurae)!, { price: "€120,00", status: "archived" });
    await page.getByPlaceholder("Short product description…").fill("A new description.");
    await page.getByRole("button", { name: "Update", exact: true }).click();
    await expect(page.getByText("Product updated.")).toBeVisible();
    expect(b.rows("custom_products").find((r) => r.id === aurae)).toMatchObject({ description: "A new description.", price: "€120,00", status: "archived" });
  });
});

test.describe("/stats", () => {
  const openStats = async (page: Page, b: MockBackend, query = "") => {
    await signInAs(page, b, "manager");
    await boot(page, { backend: b, storeId: "milano", path: `/stats${query}` });
    await expect(page.getByText("Total sessions")).toBeVisible({ timeout: T(20_000) });
  };
  const total = (page: Page) => page.getByText("Total sessions").locator("..");

  test("Today / 7 days / 30 days show that period, both ends of it", async ({ page }) => {
    const rows = sampleSessions(200, { days: 100 });
    const b = backendWith({ quiz_sessions: rows });
    await openStats(page, b);
    await expect(total(page)).toContainText("200");
    await page.getByRole("button", { name: /Filter/ }).first().click();
    for (const [label, days] of [["7 days", 6], ["30 days", 29]] as const) {
      const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - days);
      await page.getByRole("button", { name: label, exact: true }).click();
      await expect(total(page)).toContainText(String(rows.filter((r) => Date.parse(r.created_at) >= start.getTime()).length));
      expect(new URL(page.url()).searchParams.get("from")).not.toBeNull();
      expect(new URL(page.url()).searchParams.get("to")).not.toBeNull();
    }
  });

  test("a store that cannot be read shows no other store's numbers, and exports none", async ({ page }) => {
    const b = backendWith({ quiz_sessions: sampleSessions(60) });
    await openStats(page, b, "?store=milano");
    await page.getByRole("button", { name: /Filter/ }).first().click();
    b.fail("/rest/v1/quiz_sessions", { kind: "status", status: 500 }, { method: "GET" });
    await page.getByRole("button", { name: "Lisboa", exact: true }).click();
    await expect(page.getByText(/Unable to load data/)).toBeVisible({ timeout: T(20_000) });
    await expect(page.getByText("Total sessions")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Export|CSV/ }).first()).toBeDisabled();
  });

  test("a failed sign-in is recorded: without it the lock never counts", async ({ page }) => {
    const b = backendWith();
    b.rpc.set("check_login_rate_limit", () => ({ locked: false, locked_seconds: 0 }));
    b.rpc.set("record_login_attempt", () => null);
    b.fail("/auth/v1/token", { kind: "status", status: 400, body: { error: "invalid_grant", error_description: "Invalid login credentials" } });
    await boot(page, { backend: b, storeId: "milano", path: "/stats" });
    await page.getByPlaceholder("Email").fill("manager@example.com");
    await page.getByPlaceholder("Password").fill("wrong");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Invalid credentials.")).toBeVisible({ timeout: T(15_000) });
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
      await expect(page.getByRole("button", { name: /Catalog/ })).toHaveCount(0);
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
    await expect(page.getByRole("heading", { name: AURAE })).toBeVisible({ timeout: T(20_000) });
    await expect(page.getByRole("button", { name: /Management/ })).toHaveCount(0);
  });
});

test.describe("sessions and codes", () => {
  const open = async (page: Page, b: MockBackend) => {
    await openCatalog(page, b);
    await page.getByRole("button", { name: "Sessions & Codes" }).click();
  };
  const find = (page: Page) => page.getByPlaceholder(/Search by email/);

  test("finds a lead by full name, in any order", async ({ page }) => {
    const b = backendWith({ quiz_sessions: sampleSessions(60) });
    b.rows("quiz_sessions")[45].nome = "Anna"; b.rows("quiz_sessions")[45].cognome = "Verdi";
    await open(page, b);
    await find(page).fill("verdi  anna");
    await expect(page.getByText("Anna Verdi")).toBeVisible();
    await expect(page.getByText(/^1 sessions/)).toBeVisible();
  });

  test("a slow old search never replaces the newer one", async ({ page }) => {
    const b = backendWith({ quiz_sessions: sampleSessions(60) });
    await open(page, b);
    await expect(page.getByText("lead0@example.com")).toBeVisible();
    b.fail("/rest/v1/quiz_sessions", { kind: "delay", ms: 2_500 }, { times: 1 });
    await find(page).fill("lead3");
    await page.waitForTimeout(500);
    await find(page).fill("lead41@");
    await expect(page.getByText("lead41@example.com")).toBeVisible();
    await page.waitForTimeout(2_600);
    await expect(page.getByText("lead41@example.com")).toBeVisible();
    await expect(page.getByText("lead31@example.com")).toHaveCount(0);
  });

  test("a code used elsewhere is refused in plain words; a failed read is not \"No sessions\"", async ({ page }) => {
    const b = backendWith({ quiz_sessions: sampleSessions(30) });
    b.rpc.set("mark_code_redeemed", () => 0 as unknown as Row[]);
    await open(page, b);
    await page.getByRole("button", { name: "Mark as used" }).first().click();
    await expect(page.getByText("This code had already been used. Do not accept it again.")).toBeVisible();
    b.fail("/rest/v1/quiz_sessions", { kind: "status", status: 500 });
    await page.getByRole("button", { name: "Refresh" }).click();
    await expect(page.getByText(/could not be read just now/)).toBeVisible();
    await expect(page.getByText("No sessions", { exact: true })).toHaveCount(0);
    await expect(page.getByText("lead0@example.com")).toBeVisible(); // what was on screen stays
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
    for (let i = 2; i <= 7; i++) { await page.getByRole("button", { name: "Next", exact: true }).click(); await expect(page.getByText(`${i} / 7`).first()).toBeVisible(); }
    await page.getByRole("button", { name: /Delete > 7d old/ }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText(/sessions deleted/)).toBeVisible();
    await expect(page.getByText(/^lead\d+@example.com$/).first()).toBeVisible();
  });
});

test.describe("the e-mail", () => {
  const MAIL = "/rest/v1/email_template";
  const stored: Row = { language: "it", sender_name: "Shop A", subject_template: "Ciao {{nome}}", header_title: "Ecco, <strong>{{nome}}</strong>", header_subtitle: "Sub", footer_store_name: "Team A" };
  const open = async (page: Page, b: MockBackend) => {
    await openCatalog(page, b);
    await page.getByRole("button", { name: /Management/ }).click();
    await page.getByRole("button", { name: /Email/ }).click();
    await expect(page.getByRole("heading", { name: "Email Template" })).toBeVisible();
  };

  test("an emptied subject goes back to the standard one; the preview fills the variables in the title too", async ({ page }) => {
    const b = backendWith({ email_template: [{ ...stored }] });
    await open(page, b);
    await expect(page.locator("textarea").nth(0)).toHaveValue("Ciao {{nome}}");
    await page.locator("textarea").nth(0).fill("  ");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/Template .* saved/)).toBeVisible();
    expect(b.rows("email_template")[0].subject_template).toMatch(/^\{\{nome\}\}, il tuo match/);
    await page.getByRole("button", { name: "Preview" }).click();
    await expect(page.getByText("Ecco, Marco")).toBeVisible();
  });

  test("a language without a row, or templates that could not be read, are never \"saved\"", async ({ page }) => {
    const b = backendWith({ email_template: [{ ...stored }] });
    await open(page, b);
    await page.getByRole("button", { name: /English/ }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/Nothing was saved/)).toBeVisible();
    b.fail(MAIL, { kind: "status", status: 500 }, { times: 1 });
    await page.getByRole("button", { name: /Roles/ }).click();
    await page.getByRole("button", { name: /📧 Email/ }).click();
    await expect(page.getByText(/could not be read/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("textarea").nth(0)).toHaveValue("Ciao {{nome}}");
  });
});

test.describe("quiz cards", () => {
  const CARDS = "/rest/v1/quiz_cards";
  const open = async (page: Page, b: MockBackend) => {
    await openCatalog(page, b);
    await page.getByRole("button", { name: /Management/ }).click();
    await page.getByRole("button", { name: /Quiz Cards/ }).click();
    await expect(page.getByText("8 / 8 active")).toBeVisible();
  };
  const hide = (page: Page) => page.getByTitle("Hide card").first();

  test("hiding a card that was not hidden is not shown as done, one by one or together, and leaves no history", async ({ page }) => {
    const b = backendWith();
    await open(page, b);
    b.fail(CARDS, REFUSED, { method: "PATCH" });
    await hide(page).click();
    await expect(page.getByText(/^Not saved/).first()).toBeVisible();
    await expect(page.getByText("8 / 8 active")).toBeVisible();
    // …and the way Row-Level Security really refuses an UPDATE: no error, no row
    b.clearFaults();
    b.fail(CARDS, { kind: "status", status: 200, body: [] }, { method: "PATCH" });
    const tried = b.calls(CARDS, "PATCH").length;
    await hide(page).click();
    await expect.poll(() => b.calls(CARDS, "PATCH").length).toBeGreaterThan(tried);
    await page.waitForTimeout(500);
    await expect(page.getByText("8 / 8 active")).toBeVisible();
    for (const box of await page.locator('input[type="checkbox"]').all()) await box.check();
    await page.getByRole("button", { name: /Deactivate/ }).click();
    await page.waitForTimeout(800);
    await expect(page.getByText(/cards deactivated/)).toHaveCount(0);
    await expect(page.getByText("8 / 8 active")).toBeVisible();
    expect(b.calls("manager_audit_log", "POST")).toHaveLength(0);
  });

  test("an edit of a card that a colleague deleted keeps the text and says so", async ({ page }) => {
    const b = backendWith();
    await open(page, b);
    await page.getByTitle("Edit", { exact: true }).first().click();
    b.tables.quiz_cards = b.rows("quiz_cards").slice(1);
    await page.getByRole("button", { name: /^(Update|Save)/ }).last().click();
    await expect(page.getByText(/no longer exists/)).toBeVisible();
  });
});

test.describe("the consultants' guides", () => {
  const GUIDES = "/rest/v1/product_guides";
  const guide = (product_id: string, description_it: string): Row => ({ product_id, product_name: product_id, description_it, description_en: "", insight_1_it: "", insight_1_en: "", insight_2_it: "", insight_2_en: "", manager_advice_it: "", manager_advice_en: "", video_url: "" });
  const open = async (page: Page, b: MockBackend) => {
    await openCatalog(page, b);
    await page.getByRole("button", { name: /Management/ }).click();
    await page.getByRole("button", { name: /Guide/ }).click();
  };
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
    await expect(page.locator("textarea").first()).toHaveValue("WRITTEN BY HAND");
  });

  test("a slow answer never puts one product's text in another's guide; leaving asks about unsaved text", async ({ page }) => {
    const b = backendWith({ product_guides: [guide(aurae, "AURAE TEXT"), guide("lunaring-halo", "LUNARING TEXT")] });
    await open(page, b);
    await expect(pick(page, AURAE)).toBeVisible();
    b.fail(GUIDES, { kind: "delay", ms: 1_500 }, { times: 1 });
    await pick(page, AURAE).click();
    await page.getByRole("button", { name: /Back to products/ }).click();
    await pick(page, "Lunaring").click();
    await expect(page.locator("textarea").first()).toHaveValue("LUNARING TEXT");
    await page.waitForTimeout(1_700);
    await expect(page.locator("textarea").first()).toHaveValue("LUNARING TEXT");
    await page.locator("textarea").first().fill("half a sentence");
    page.once("dialog", (d) => d.dismiss());
    await page.getByRole("button", { name: /Back to products/ }).click();
    await expect(page.locator("textarea").first()).toHaveValue("half a sentence");
  });
});

test.describe("the history", () => {
  test("names what happened, covers more than 200 changes, and a failed read is not an empty history", async ({ page }) => {
    const entry = (i: number, action: string, new_active: boolean | null): Row => ({ id: `e${i}`, created_at: new Date(Date.now() - i * 60_000).toISOString(), action, product_id: action.startsWith("quiz") ? "quiz_card:3" : aurae, old_active: null, new_active, store_id: "milano", user_id: "u", user_email: "manager@example.com" });
    const b = backendWith({ manager_audit_log: [entry(0, "quiz_card_edit", null), entry(1, "quiz_card_delete", false), ...Array.from({ length: 1_200 }, (_, i) => entry(i + 2, "product_toggle", i % 2 === 0))] });
    await openCatalog(page, b);
    b.fail("/rest/v1/manager_audit_log", { kind: "status", status: 500 }, { times: 1 });
    await page.getByRole("button", { name: "History" }).click();
    await expect(page.getByText("The history could not be loaded")).toBeVisible();
    await page.getByRole("button", { name: /Refresh/ }).first().click();
    await expect(page.getByText("Card edited")).toBeVisible();
    await expect(page.getByText("Card deleted")).toBeVisible();
    await expect(page.getByText("1202", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Show older changes \(1002 more\)/ })).toBeVisible();
  });
});

test.describe("coming and going", () => {
  const hasSession = (page: Page) => page.evaluate(() => sessionStorage.getItem("sb-placeholder-auth-token") !== null);

  test("Log out works without a connection too", async ({ page }) => {
    const b = backendWith();
    await openCatalog(page, b);
    b.fail("/auth/v1/logout", { kind: "abort" });
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page.getByPlaceholder("Password")).toBeVisible();
    expect(await hasSession(page)).toBe(false);
  });

  test("looking at another store does not move this device's kiosk there; Quiz opens the kiosk", async ({ page }) => {
    const b = backendWith();
    await openCatalog(page, b);
    await go(page, "Milano", /Lisboa/);
    await expect(page.getByRole("button", { name: /Lisboa/ }).first()).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("wb_store_id"))).toBe("milano");
    await page.getByRole("button", { name: "Quiz", exact: true }).click();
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
