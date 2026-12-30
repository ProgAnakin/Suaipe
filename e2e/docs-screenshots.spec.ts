import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MockBackend } from "./support/mock-backend";
import { HERO_ANSWERS, demoGuides, demoLeads, demoTables, demoVisits } from "./support/demo-data";
import { answerAll, attractCta, boot, claimButton, consentBox, fillWelcome, restartButton, startGame, tapToStart } from "./support/kiosk";
import { openPlace, signInAs } from "./support/staff";
import { buildEmail, fillTemplate } from "../supabase/functions/on-session-created/email";

// Takes the screenshots used by README.md, docs/ and the PWA manifest from the REAL app —
// `npm run docs:screenshots`. The build has neutral stores ("Store A" / "Store B", see
// playwright.config.ts) and the backend is the in-memory mock with FICTIONAL sample data
// (example.com addresses, invented gadget brands): nothing here comes from production.

const DOCS = fileURLToPath(new URL("../docs/screenshots/", import.meta.url));
const PUBLIC = fileURLToPath(new URL("../public/screenshots/", import.meta.url));

test.use({ serviceWorkers: "block" });
test.describe.configure({ timeout: 240_000 });

// ── helpers ──────────────────────────────────────────────────────────────────────────────────
async function settle(page: Page, ms = 1_800) { await page.waitForTimeout(ms); }
/**
 * Writes docs/screenshots/<name>.<ext>. The kiosk screens are JPEG (large soft gradients: ~10x smaller than
 * PNG at the same look); the staff screens are PNG (small, and their text stays crisp).
 * `alsoPublic` also copies the file into public/screenshots (the PWA manifest's install-UI screenshots).
 */
async function shot(page: Page, name: string, { jpeg = false, alsoPublic = false }: { jpeg?: boolean; alsoPublic?: boolean } = {}) {
  const file = `${name}.${jpeg ? "jpg" : "png"}`;
  fs.mkdirSync(path.dirname(`${DOCS}${file}`), { recursive: true });
  await page.screenshot({ path: `${DOCS}${file}`, ...(jpeg ? { type: "jpeg" as const, quality: 90 } : {}) });
  if (alsoPublic) { fs.mkdirSync(PUBLIC, { recursive: true }); fs.copyFileSync(`${DOCS}${file}`, `${PUBLIC}${file}`); }
}

test("kiosk (vitrine): lying down, every screen has a layout of its own", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 1024 });
  const { t } = await boot(page, { backend: new MockBackend(demoTables()), storeId: "store-a", lang: "en", storage: { wb_ui: "2" } });
  await expect(attractCta(page, t)).toBeVisible();
  await settle(page, 2_600);
  await shot(page, "vitrine/attract-landscape", { jpeg: true });
  await tapToStart(page, t);
  await fillWelcome(page, t, { first: "Marco", last: "Rossi", email: "marco.rossi@example.com" });
  await startGame(page, t);
  await answerAll(page, t, HERO_ANSWERS.slice(0, 5));
  await settle(page);
  await shot(page, "vitrine/quiz-landscape", { jpeg: true });
  await answerAll(page, t, HERO_ANSWERS.slice(5));
  await expect(claimButton(page, t)).toBeVisible({ timeout: 20_000 });
  await settle(page, 3_600);
  await shot(page, "vitrine/result-landscape", { jpeg: true });
});

// both looks: the one the stores run today (docs/screenshots/*.jpg, also what the PWA manifest shows) and the new one, "Vitrine"
for (const look of ["current", "vitrine"] as const) test(`kiosk (${look}): attract → welcome → quiz → result → success`, async ({ page }) => {
  const live = look === "current";
  const picture = (name: string, alsoPublic = false) => shot(page, live ? name : `vitrine/${name}`, { jpeg: true, alsoPublic: live && alsoPublic });
  const backend = new MockBackend(demoTables());
  // a fixed random seed: the same tie-break, the same confetti, the same screenshot every time
  await page.context().addInitScript(() => {
    let s = 20261011 >>> 0;
    Math.random = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  });
  const { t } = await boot(page, { backend, storeId: "store-a", lang: "en", storage: { wb_ui: live ? "1" : "2" } });

  await expect(attractCta(page, t)).toBeVisible();
  await settle(page, 2_600);
  await picture("attract", true);

  await tapToStart(page, t);
  await fillWelcome(page, t, { first: "Marco", last: "Rossi", email: "marco.rossi@example.com" });
  await expect(consentBox(page)).toBeChecked();
  await settle(page, 1_200);
  await picture("welcome");

  await startGame(page, t);
  await answerAll(page, t, HERO_ANSWERS.slice(0, 4));
  await settle(page, 700); // the answered card has left: only the next one can be taken by the hand
  // a card in the middle of a swipe to the right: the YES stamp is showing
  const card = page.locator("[aria-roledescription='quiz card']").first();
  await expect(card).toBeVisible();
  const box = (await card.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 140, box.y + box.height / 2 - 12, { steps: 12 });
  await settle(page, 300);
  await picture("quiz", true);
  await page.mouse.up();
  await settle(page, 700);
  await answerAll(page, t, HERO_ANSWERS.slice(5)); // letting go of the pushed card was the fifth answer

  await expect(claimButton(page, t)).toBeVisible({ timeout: 20_000 });
  await settle(page, 3_600);
  await picture("result", true);

  await claimButton(page, t).click();
  await expect(restartButton(page, t)).toBeVisible({ timeout: 15_000 });
  await settle(page, 2_800);
  await picture("success");
  expect(backend.rows("quiz_sessions")).toHaveLength(1);
});

test("manager: customers and their codes", async ({ page }) => {
  const tables = demoTables();
  tables.quiz_sessions = demoLeads(118);
  const backend = new MockBackend(tables);
  await signInAs(page, backend, "manager");
  await boot(page, { backend, storeId: "store-a", lang: "en" });
  await page.setViewportSize({ width: 1366, height: 1024 });
  await page.goto("/manager", { waitUntil: "domcontentloaded" });
  await openPlace(page, "Customers");
  await expect(page.getByText("118 sign-ups in all stores.")).toBeVisible({ timeout: 20_000 });
  await page.locator("main .s-day .s-row").first().click(); // a ticket open beside the list
  await expect(page.getByRole("region", { name: "Code" })).toBeVisible();
  await settle(page, 1_200);
  await shot(page, "manager", { alsoPublic: true }); // the manifest's "wide" install screenshot too
});

test("the e-mail the customer receives", async ({ page, baseURL }) => {
  const tables = demoTables(), product = tables.custom_products.find((p) => p.id === "brevia-gopress")!;
  const html = buildEmail({
    lang: "en", nome: "Marco", cognome: "Rossi", email: "marco.rossi@example.com", pct: 98, code: "SUP-9B6E622A05", faq: [], siteUrl: baseURL!,
    tpl: fillTemplate({ ...tables.email_template[0], note: "" }, "en", "Marco", 98),
    productName: "Brevia GoPress", productPrice: String(product.price), productImage: String(product.image_url), productVideo: "",
  });
  await page.setViewportSize({ width: 760, height: 1000 });
  await page.route("**/mail.html", (route) => route.fulfill({ contentType: "text/html", body: html }));
  await page.goto("/mail.html");
  await expect.poll(() => page.evaluate(() => [...document.images].every((i) => i.naturalWidth > 0))).toBe(true);
  await shot(page, "mail", { jpeg: true });
});

// the staff pages lying down, as they are used at the counter
const staffPage = async (page: Page, tables = demoTables(), path = "/manager") => {
  const backend = new MockBackend(tables);
  await signInAs(page, backend, "manager");
  await boot(page, { backend, storeId: "store-a", lang: "en" });
  await page.setViewportSize({ width: 1366, height: 1024 });
  await page.goto(path, { waitUntil: "domcontentloaded" });
};

test("manager: a store's products, one of them open", async ({ page }) => {
  await staffPage(page);
  await page.getByText("Brevia GoPress").first().click({ timeout: 20_000 });
  await expect(page.getByText("The kiosk may suggest it")).toBeVisible();
  await settle(page, 1_200);
  await shot(page, "products");
});

test("manager: the e-mail beside what the customer receives", async ({ page }) => {
  await staffPage(page, demoTables(), "/manager?p=email");
  await expect(page.getByRole("heading", { name: "E-mail" }).first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: /^English/ }).click();
  await expect(page.frameLocator("iframe").getByText("We found your match!")).toBeVisible();
  await settle(page, 1_800);
  await shot(page, "email");
});

test("stats: the dashboard", async ({ page }) => {
  const tables = demoTables();
  tables.quiz_sessions = demoLeads(118);
  tables.quiz_funnel_events = demoVisits(tables.quiz_sessions);
  const backend = new MockBackend(tables);
  await signInAs(page, backend, "manager");
  await boot(page, { backend, storeId: "store-a", lang: "en" });
  await page.setViewportSize({ width: 1366, height: 1024 });
  await page.goto("/stats", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".s-answer .s-big")).toBeVisible({ timeout: 20_000 });
  await settle(page, 1_800);
  await shot(page, "stats");
});

test("consultants: a product guide", async ({ page }) => {
  const tables = demoTables();
  tables.product_guides = demoGuides();
  const backend = new MockBackend(tables);
  await signInAs(page, backend, "consulente");
  await boot(page, { backend, storeId: "store-a", lang: "en" });
  await page.setViewportSize({ width: 1366, height: 1024 });
  await page.goto("/consulente", { waitUntil: "domcontentloaded" });
  await page.getByText("Brevia GoPress", { exact: false }).first().click({ timeout: 20_000 });
  await expect(page.getByText(/espresso, anywhere/)).toBeVisible({ timeout: 10_000 });
  await settle(page, 1_000);
  await shot(page, "consulente");
});
