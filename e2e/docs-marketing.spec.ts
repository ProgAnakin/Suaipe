import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { MockBackend } from "./support/mock-backend";
import { HERO_ANSWERS, demoLeads, demoTables } from "./support/demo-data";
import { answerAll, attractCta, boot, claimButton, fillWelcome, restartButton, startGame, tapToStart } from "./support/kiosk";
import { signInAs } from "./support/staff";

// The social-media pictures: first the app's REAL screens (new look, fictional data), then docs/marketing/kit photographs
// every piece with those screens in it. `npm run docs:marketing` writes docs/marketing/<language>/<piece>.jpg.

const LANGS = ["en", "pt", "it"] as const;
const PIECES = ["1-hook", "2-quiz", "3-match", "4-mail", "5-shop", "6-cta", "square", "in-store", "story-question", "story-match", "link", "wide", "cover"];
/** the README's own: the repository's card and the three boards of the look */
const README_PIECES = ["social", "look-logo", "look-topics", "look-system"];
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const SCREENS = here("../node_modules/.cache/marketing"), OUT = here("../docs/marketing"), KIT = here("../docs/marketing/kit/kit.html");

test.use({ serviceWorkers: "block" });
test.describe.configure({ timeout: 240_000 });

for (const lang of LANGS) test(`marketing ${lang}`, async ({ browser }) => {
  const shots = `${SCREENS}/${lang}`;
  fs.mkdirSync(shots, { recursive: true });
  if (!process.env.KIT_ONLY) {
    const page = await browser.newPage({ viewport: { width: 1024, height: 1366 }, deviceScaleFactor: 1.5, baseURL: "http://127.0.0.1:4180", serviceWorkers: "block" });
    const shot = (name: string) => page.screenshot({ path: `${shots}/${name}.jpg`, type: "jpeg", quality: 94 });
    const { t } = await boot(page, { backend: new MockBackend(demoTables(lang)), storeId: "store-a", lang, storage: { wb_ui: "2" } });
    await expect(attractCta(page, t)).toBeVisible();
    await page.waitForTimeout(2_500);
    await shot("attract");
    await tapToStart(page, t);
    await fillWelcome(page, t, { first: "Marco", last: "Rossi", email: "marco.rossi@example.com" });
    await startGame(page, t);
    await answerAll(page, t, HERO_ANSWERS.slice(0, 1));
    await page.waitForTimeout(1_800);
    await shot("quiz");
    await answerAll(page, t, HERO_ANSWERS.slice(1));
    await expect(claimButton(page, t)).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(3_500);
    await shot("result");
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(3_000);
    await shot("success");
    await page.context().close();

    const staff = await browser.newPage({ viewport: { width: 1024, height: 1100 }, deviceScaleFactor: 1.6, baseURL: "http://127.0.0.1:4180", serviceWorkers: "block" });
    const tables = demoTables();
    tables.quiz_sessions = demoLeads(118);
    const visits = (type: string, n: number) => Array.from({ length: n }, () => ({ funnel_key: crypto.randomUUID(), event_type: type, store_id: "store-a", created_at: new Date().toISOString() }));
    tables.quiz_funnel_events = [...visits("quiz_started", 240), ...visits("result_shown", 176), ...visits("claimed", 118)];
    const backend = new MockBackend(tables);
    await signInAs(staff, backend, "manager");
    await boot(staff, { backend, storeId: "store-a", lang, path: "/stats" });
    await expect(staff.getByText("TOTAL SESSIONS")).toBeVisible({ timeout: 20_000 });
    await staff.waitForTimeout(1_800);
    await staff.screenshot({ path: `${shots}/stats.jpg`, type: "jpeg", quality: 94, clip: { x: 92, y: 0, width: 840, height: 980 } });
    await staff.context().close();
  }

  fs.mkdirSync(`${OUT}/${lang}`, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1920 }, deviceScaleFactor: 1 });
  for (const piece of lang === "en" ? [...PIECES, ...README_PIECES] : PIECES) {
    await page.goto(`file://${KIT}?piece=${piece}&lang=${lang}&screens=file://${SCREENS}`);
    await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
    // no word may leave the picture
    expect(await page.evaluate(() => { const r = document.querySelector(".piece")!.getBoundingClientRect(); return [...document.querySelectorAll("h1,p,b,.btn,.fine")].filter((e) => { const b = e.getBoundingClientRect(); return b.left < r.left || b.right > r.right || b.bottom > r.bottom; }).map((e) => e.textContent); }), piece).toEqual([]);
    const path = piece === "social" ? here("../docs/socialpreview.png") : piece.startsWith("look-") ? here(`../docs/media/${piece}.jpg`) : `${OUT}/${lang}/${piece}.jpg`;
    await page.locator(".piece").screenshot(path.endsWith(".png") ? { path } : { path, type: "jpeg", quality: 93 });
  }
  await page.context().close();
});
