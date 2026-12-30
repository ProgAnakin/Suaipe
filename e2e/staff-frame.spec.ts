import { test, expect, type Page } from "@playwright/test";
import { MockBackend, seedTables } from "./support/mock-backend";
import { attractCta, boot, T, tapToStart } from "./support/kiosk";
import { choose, sampleSessions, signInAs } from "./support/staff";

// What holds on EVERY staff page: nothing smaller than a finger, nothing wider than the screen, the keyboard can do what the finger
// does — and the look of these pages stays in them: a kiosk opened after them is the kiosk of before, pixel by pixel.

test.use({ serviceWorkers: "block" });
test.describe.configure({ timeout: T(120_000) });

const guide = (product_id: string) => ({ product_id, product_name: product_id, description_it: "Testo", description_en: "Text", insight_1_it: "Uno", insight_1_en: "One", insight_2_it: "", insight_2_en: "", manager_advice_it: "", manager_advice_en: "", video_url: "" });
const backend = () => new MockBackend({ ...seedTables(), quiz_sessions: sampleSessions(60, { days: 5 }), product_guides: [guide("aurae-pulse-pro")],
  manager_audit_log: [{ id: "e1", created_at: new Date().toISOString(), action: "product_toggle", product_id: "aurae-pulse-pro", old_active: true, new_active: false, store_id: "milano", user_id: "u", user_email: "a.rather.long.address.of.a.person@a-rather-long-domain.example.com" }] });

const PAGES = [
  ["/manager?p=products", /^Products in/], ["/manager?p=customers", "Customers"], ["/manager?p=guides", "Guides"], ["/manager?p=cards", "Quiz questions"],
  ["/manager?p=email", "E-mail"], ["/manager?p=staff", "Staff"], ["/manager?p=history", "History"], ["/stats", /Last 7 days/], ["/stats?view=signups", "Sign-ups"],
] as const;

/** what a finger could miss: buttons, fields and links under 44 px in both directions of touch, unless a taller neighbour (its label, its row) takes the touch */
const tooSmall = (page: Page) => page.evaluate(() => {
  const visible = (e: Element) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && !e.closest("[aria-hidden=true]"); };
  /** the area that answers: the element and what its ::before / ::after add around it */
  const height = (e: Element) => {
    const own = e.getBoundingClientRect().height;
    return Math.max(own, ...["::before", "::after"].map((p) => { const s = getComputedStyle(e, p); return s.content === "none" || s.position !== "absolute" ? 0 : parseFloat(s.height) || 0; }));
  };
  return [...document.querySelectorAll(".staff :is(button,a[href],input:not([type=file]),select,textarea,[role=switch])")].filter((e) => visible(e) && height(e) < 43.5)
    .map((e) => `${e.tagName} "${(e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 40)}" ${Math.round(height(e))}px`);
});
const sideways = (page: Page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth);

for (const [width, height] of [[320, 640], [390, 844], [820, 1180], [1194, 834]] as const) {
  test(`${width} × ${height}: every place fits the screen, and everything to touch is at least 44 px`, async ({ page }) => {
    const b = backend();
    await page.setViewportSize({ width, height });
    await signInAs(page, b, "manager");
    await boot(page, { backend: b, storeId: "milano", path: "/manager" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: T(20_000) }); // the session is in: nothing else is on its way
    for (const [path, title] of PAGES) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible({ timeout: T(20_000) });
      await page.waitForTimeout(600);
      expect(await sideways(page), `${path} scrolls sideways`).toBeLessThanOrEqual(0);
      expect(await tooSmall(page), path).toEqual([]);
    }
    // …and what opens over them
    await page.goto("/manager?p=products", { waitUntil: "domcontentloaded" });
    await page.locator('[data-product="aurae-pulse-pro"]').getByText("Aurae Pulse Pro", { exact: true }).click({ timeout: T(20_000) });
    await expect(page.locator("[data-panel]")).toBeVisible();
    expect(await tooSmall(page), "the panel of a product").toEqual([]);
    await page.getByRole("button", { name: "Edit name, text and topics" }).click();
    await expect(page.getByRole("dialog", { name: "Edit product" })).toBeVisible();
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    expect(await tooSmall(page), "the form of a product").toEqual([]);
    await page.goto("/manager?p=customers", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Name1 Surname1/ }).click({ timeout: T(20_000) });
    await expect(page.getByRole("button", { name: "Mark as used" })).toBeVisible();
    expect(await tooSmall(page), "a ticket").toEqual([]);
  });
}

test("a consultant's pages fit and are touchable too", async ({ page }) => {
  const b = backend();
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAs(page, b, "consulente");
  await boot(page, { backend: b, storeId: "milano", path: "/consulente" });
  const product = page.getByRole("button", { name: /Aurae Pulse Pro/ });
  await expect(product).toBeVisible({ timeout: T(20_000) });
  for (let i = 0; i < 2; i++) {
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    expect(await tooSmall(page)).toEqual([]);
    if (!i) { await product.click(); await expect(page.getByRole("heading", { level: 1, name: "Aurae Pulse Pro" })).toBeVisible(); }
  }
});

test("a sheet over a sheet: Tab stays inside, Esc closes only the top one, the focus goes back to where it came from", async ({ page }) => {
  const b = backend();
  await page.setViewportSize({ width: 820, height: 1180 });
  await signInAs(page, b, "manager");
  await boot(page, { backend: b, storeId: "milano", path: "/manager" });
  const row = page.locator('[data-product="aurae-pulse-pro"] .s-open');
  await row.click({ timeout: T(20_000) });
  const below = page.getByRole("dialog", { name: "Milano" }), above = page.getByRole("dialog", { name: "E-mail questions" });
  await below.getByRole("button", { name: /Questions in the e-mail/ }).click();
  await expect(above).toBeVisible();
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press("Tab");
    expect(await above.evaluate((e) => e.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(above).toHaveCount(0);
  await expect(below).toBeVisible();
  await expect(below.getByRole("button", { name: /Questions in the e-mail/ })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(below).toHaveCount(0);
  await expect(row).toBeFocused();
});

for (const look of ["1", "2"]) {
  test(`the kiosk (look ${look}) is the same before and after the staff pages`, async ({ page }) => {
    const b = new MockBackend(seedTables());
    await page.setViewportSize({ width: 1194, height: 834 });
    // everything still, so that two pictures of the same screen are the same picture
    await page.emulateMedia({ reducedMotion: "reduce" });
    const { t } = await boot(page, { backend: b, storeId: "milano", storage: { wb_ui: look } });
    const styles = () => page.evaluate(() => JSON.stringify([document.documentElement, document.body, ...document.querySelectorAll("#root *")].map((e) => { const s = getComputedStyle(e); return [e.tagName, s.fontFamily, s.fontSize, s.color, s.backgroundColor, s.borderRadius, s.overflow, s.position, s.width, s.height, s.getPropertyValue("--primary"), s.getPropertyValue("--background")]; })));
    const welcome = async () => {
      await expect(attractCta(page, t)).toBeVisible({ timeout: T(20_000) });
      await tapToStart(page, t);
      await expect(page.locator("input[type=email]")).toBeVisible();
      await page.mouse.move(0, 0);
      await page.waitForTimeout(1_500);
      return { styles: await styles(), picture: await page.screenshot({ animations: "disabled", caret: "hide" }) };
    };
    const before = await welcome();
    await signInAs(page, b, "manager");
    await page.goto("/manager", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /^Products in/ })).toBeVisible({ timeout: T(20_000) });
    await choose(page, "Account", /Back to the kiosk/); // in the same document: the staff styles are loaded and stay loaded
    const after = await welcome();
    expect(after.styles).toBe(before.styles);
    expect(after.picture.equals(before.picture), "a pixel of the kiosk changed").toBe(true);
  });
}

test("at the door of the staff pages the logo is whole: its halves meet and stay", async ({ page }) => {
  await boot(page);
  await page.goto("/stats");
  const halves = page.locator(".s-halves img");
  await expect(halves).toHaveCount(2);
  await expect.poll(() => halves.evaluateAll(([a, b]) => Math.round(Math.abs(a.getBoundingClientRect().x - b.getBoundingClientRect().x)))).toBe(0);
});
