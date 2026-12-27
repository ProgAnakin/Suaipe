import { test, expect, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { MockBackend } from "./support/mock-backend";
import { HERO_ANSWERS, demoTables } from "./support/demo-data";
import { Recorder, prepareFilm } from "./support/recorder";
import { attractCta, boot, claimButton, fillWelcome, noButton, startGame, tapToStart, yesButton } from "./support/kiosk";

// The films of the README: the REAL kiosk in the new look ("Vitrine"), recorded frame by frame with fictional data.
// `npm run docs:films` runs this and then scripts/docs-films.sh, which turns the frames into docs/media/*.webp.

const FRAMES = fileURLToPath(new URL("../node_modules/.cache/films/", import.meta.url));
const FPS = 30;
const VISITOR = { first: "Marco", last: "Rossi", email: "marco.rossi@example.com" };

test.use({ serviceWorkers: "block" });
test.describe.configure({ timeout: 900_000 });

async function open(page: Page, name: string, every = 1, around?: ConstructorParameters<typeof Recorder>[4]) {
  await prepareFilm(page);
  const { t } = await boot(page, { backend: new MockBackend(demoTables()), storeId: "store-a", lang: "en", storage: { wb_ui: "2" } });
  return { t, film: new Recorder(page, `${FRAMES}${name}`, FPS, every, around) };
}

test("attract: the S opens and the next product comes out of it", async ({ page }) => {
  const { t, film } = await open(page, "attract");
  await expect(attractCta(page, t)).toBeVisible();
  await page.waitForTimeout(1_500);
  await film.freeze();
  await film.run(8);
});

test("quiz: one no, one yes", async ({ page }) => {
  const { t, film } = await open(page, "quiz");
  await tapToStart(page, t);
  await fillWelcome(page, t, VISITOR);
  await startGame(page, t);
  await page.waitForTimeout(1_500);
  await film.freeze();
  await film.run(0.9);
  const swipe = async (dx: number) => {
    const box = (await page.locator(".k-card").last().boundingBox())!;
    const x = box.x + box.width / 2, y = box.y + box.height * 0.7;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 16; i++) { await page.mouse.move(x + dx * (1 - (1 - i / 16) ** 2), y); await film.run(1 / FPS); }
    await film.run(0.3);
    await page.mouse.up();
    await film.run(1.9);
  };
  await swipe(-200);
  await swipe(240);
});

test("match: the last answer, the halves close, the product lands; then the code is on its way", async ({ page }) => {
  const { t, film } = await open(page, "match");
  await tapToStart(page, t);
  await fillWelcome(page, t, VISITOR);
  await startGame(page, t);
  for (const yes of HERO_ANSWERS.slice(0, 7)) { await (yes ? yesButton : noButton)(page, t).click(); await page.waitForTimeout(500); }
  await page.waitForTimeout(600);
  await film.freeze();
  await film.run(0.7);
  await noButton(page, t).click();
  await film.run(4);
  await claimButton(page, t).click();
  for (let i = 0; i < 5; i++) { await page.waitForTimeout(60); await film.run(1 / FPS); }
  await film.run(3.6);
});

test("cards: the eight questions, each with its own object and movement", async ({ page }) => {
  const { t, film } = await open(page, "cards", 2, { selector: ".k-card", top: 128, side: 26, bottom: 26 });
  await tapToStart(page, t);
  await fillWelcome(page, t, VISITOR);
  await startGame(page, t);
  await page.waitForTimeout(1_200);
  await page.addStyleTag({ content: ".k-top{visibility:hidden}" }); // only the cards
  await film.freeze();
  for (const yes of HERO_ANSWERS) {
    await film.run(3);
    await (yes ? yesButton : noButton)(page, t).click();
    await page.clock.runFor(900);
  }
});
