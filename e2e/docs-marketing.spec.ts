import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { MockBackend } from "./support/mock-backend";
import { HERO_ANSWERS, demoTables } from "./support/demo-data";
import { answerAll, attractCta, boot, claimButton, fillWelcome, restartButton, startGame, tapToStart } from "./support/kiosk";

// The social-media pictures: first the app's REAL screens (new look, fictional data), then docs/marketing/kit photographs
// every piece with those screens in it. `npm run docs:marketing` writes docs/marketing/<language>/<piece>.jpg.
// KIT_ONLY=1 keeps the screens of the last run; PIECES=eyes,help makes only those.

const LANGS = ["en", "pt", "it"] as const;
/** the README's own: the repository's card and the board of the look */
const README_PIECES = ["social", "look-system"];
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const SCREENS = here("../node_modules/.cache/marketing"), OUT = here("../docs/marketing"), KIT = here("../docs/marketing/kit/kit.html");
const PIECES = [...fs.readFileSync(here("../docs/marketing/kit/pieces.js"), "utf8").matchAll(/^ +"([\w-]+)": \[\d+|, "([\w-]+)": \[\d+/gm)].map((m) => m[1] ?? m[2]).filter((p) => !README_PIECES.includes(p));
const WANTED = process.env.PIECES?.split(",");
const BASE = "http://127.0.0.1:4180", ANA = { first: "Ana", last: "Souza", email: "ana.souza@example.com" };

test.use({ serviceWorkers: "block" });
test.describe.configure({ timeout: 280_000 });

const open = (browser: import("@playwright/test").Browser, width: number, height: number, deviceScaleFactor: number) => browser.newPage({ viewport: { width, height }, deviceScaleFactor, baseURL: BASE, serviceWorkers: "block" });

for (const lang of LANGS) test(`marketing ${lang}`, async ({ browser }) => {
  const shots = `${SCREENS}/${lang}`;
  fs.mkdirSync(shots, { recursive: true });
  if (!process.env.KIT_ONLY) {
    const page = await open(browser, 1024, 1366, 1.5);
    const shot = (name: string) => page.screenshot({ path: `${shots}/${name}.jpg`, type: "jpeg", quality: 94 });
    const { t } = await boot(page, { backend: new MockBackend(demoTables(lang)), storeId: "store-a", lang, storage: { wb_ui: "2" } });
    await expect(attractCta(page, t)).toBeVisible();
    await page.waitForTimeout(2_000);
    await shot("attract");
    await tapToStart(page, t);
    await fillWelcome(page, t, ANA);
    await page.waitForTimeout(1_500);
    await shot("welcome");
    await startGame(page, t);
    for (const [name, from, to] of [["quiz1", 0, 0], ["quiz5", 0, 4]] as const) {
      if (to > from) await answerAll(page, t, HERO_ANSWERS.slice(from, to));
      await expect(page.locator(".k-count")).toHaveText(t.quiz.questionOf(to + 1, 8));
      await page.waitForTimeout(2_300);
      await shot(name);
    }
    await answerAll(page, t, HERO_ANSWERS.slice(4));
    await expect(claimButton(page, t)).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(3_500);
    await shot("result");
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(3_000);
    await shot("success");
    await page.context().close();
  }

  fs.mkdirSync(`${OUT}/${lang}`, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1920 }, deviceScaleFactor: 1 });
  for (const piece of (lang === "en" ? [...PIECES, ...README_PIECES] : PIECES).filter((p) => !WANTED || WANTED.includes(p))) {
    await page.goto(`file://${KIT}?piece=${piece}&lang=${lang}&screens=file://${SCREENS}`);
    await expect(page.locator(".piece")).toBeVisible();
    await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
    // no word may leave the picture
    expect.soft(await page.evaluate(() => { const r = document.querySelector(".piece")!.getBoundingClientRect(); return [...document.querySelectorAll("h1,p,.say,.fine,.logo")].filter((e) => { const b = e.getBoundingClientRect(); return b.left < r.left || b.right > r.right || b.bottom > r.bottom || b.top < r.top; }).map((e) => e.textContent); }), `${lang} ${piece}`).toEqual([]);
    const path = piece === "social" ? here("../docs/socialpreview.png") : piece.startsWith("look-") ? here(`../docs/media/${piece}.jpg`) : `${OUT}/${lang}/${piece}.jpg`;
    await page.locator(".piece").screenshot(path.endsWith(".png") ? { path } : { path, type: "jpeg", quality: 90 });
  }
  await page.context().close();
});
