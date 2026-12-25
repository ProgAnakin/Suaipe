import { test, expect, type Page } from "@playwright/test";
import { MockBackend, seedTables } from "./support/mock-backend";
import { answerAll, appErrors, attractCta, boot, claimButton, emailInput, fillWelcome, labelRe, restartButton, screenText, startButton, startGame, T, tapToStart, yesButton } from "./support/kiosk";

// What only the redesigned kiosk has (docs/design/vitrine). Everything it shares with the old one — the whole visit, the
// failures, the sizes, the languages — is covered by the other suites, run with E2E_LOOK=2.

test.use({ serviceWorkers: "block" });
test.describe.configure({ timeout: T(60_000) });

const NEW = { wb_ui: "2" };
const topic = (page: Page) => page.locator("main.k-quiz");

test("the switch: off unless it is asked for, and “1” brings the old look back on one device", async ({ page }) => {
  const { t } = await boot(page, { storage: { wb_ui: "1" } });
  await expect(attractCta(page, t)).toBeVisible();
  await expect(page.locator(".kiosk")).toHaveCount(0);
});

test("a hurried customer: a tap every 120 ms answers every question once and reaches the result", async ({ page }) => {
  const { backend, errors, t } = await boot(page, { storage: NEW });
  await tapToStart(page, t);
  await fillWelcome(page, t);
  await startGame(page, t);
  const seen = new Set<string>();
  const until = Date.now() + T(20_000);
  while (Date.now() < until && !(await claimButton(page, t).isVisible())) {
    seen.add((await topic(page).locator(".k-count").textContent({ timeout: 200 }).catch(() => "")) ?? "");
    await yesButton(page, t).click({ timeout: 200, force: true }).catch(() => {});
    await page.waitForTimeout(120);
  }
  await expect(claimButton(page, t)).toBeVisible();
  for (let n = 1; n <= 8; n++) expect([...seen], `question ${n} was jumped over`).toContain(t.quiz.questionOf(n, 8));
  await claimButton(page, t).click();
  await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
  expect(backend.rows("quiz_sessions")).toHaveLength(1);
  expect(appErrors(errors)).toEqual([]);
});

test("pushing the card answers; letting go halfway does not", async ({ page }) => {
  const { t } = await boot(page, { storage: NEW });
  await tapToStart(page, t);
  await fillWelcome(page, t);
  await startGame(page, t);
  const push = async (dx: number) => {
    const box = (await page.locator(".k-card").last().boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.7];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y, { steps: 12 });
    await page.waitForTimeout(150); // a slow hand: the distance decides, not the speed
    await page.mouse.up();
  };
  await page.waitForTimeout(2000); // the first card nudges itself once
  await push(40);
  await page.waitForTimeout(500);
  await expect(page.getByText(t.quiz.questionOf(1, 8))).toBeVisible();
  await push(-200);
  await expect(page.getByText(t.quiz.questionOf(2, 8))).toBeVisible();
  await push(200);
  await expect(page.getByText(t.quiz.questionOf(3, 8))).toBeVisible();
});

test("a store without discounts never mentions a code", async ({ page }) => {
  const tables = seedTables();
  tables.product_settings = tables.custom_products.map((p) => ({ store_id: "milano", product_id: p.id, is_active: true, discount_percent: 0 }));
  const { t } = await boot(page, { backend: new MockBackend(tables), storage: NEW });
  const silent = async (screen: string) => expect(await screenText(page), screen).not.toMatch(/\bcode\b|discount/i);
  await expect(attractCta(page, t)).toBeVisible();
  await silent("attract");
  await tapToStart(page, t);
  await expect(page.getByText(t.welcome.emailUseNoCode)).toBeVisible();
  await silent("welcome");
  await fillWelcome(page, t);
  await startGame(page, t);
  await answerAll(page, t);
  await claimButton(page, t).or(page.getByRole("button", { name: labelRe(t.result.ctaNoDiscount) })).first().click();
  await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
  await silent("success");
});

test("“Are you still there?”: a touch anywhere continues the visit, “start again” really starts again", async ({ page }) => {
  // the 45 s of the quiz pass in 2.5 s; the countdown keeps its own pace
  await page.addInitScript(() => {
    const real = window.setTimeout.bind(window);
    window.setTimeout = ((f: TimerHandler, ms?: number, ...a: unknown[]) => real(f, ms === 45_000 ? 2_500 : ms, ...a)) as typeof window.setTimeout;
  });
  const { t } = await boot(page, { storage: NEW });
  await tapToStart(page, t);
  await fillWelcome(page, t);
  await startGame(page, t);
  const dialog = page.getByRole("dialog", { name: t.inactivity.title });
  await expect(dialog).toBeVisible({ timeout: T(10_000) });
  await page.mouse.click(30, page.viewportSize()!.height / 2);
  await expect(dialog).toBeHidden();
  await expect(topic(page)).toBeVisible();
  await expect(dialog).toBeVisible({ timeout: T(10_000) });
  await page.getByRole("button", { name: t.inactivity.restart }).click();
  await expect(attractCta(page, t)).toBeVisible();
  await tapToStart(page, t);
  await expect(emailInput(page, t)).toHaveValue(""); // nothing of the previous visitor
  await expect(startButton(page, t)).toBeVisible();
});
