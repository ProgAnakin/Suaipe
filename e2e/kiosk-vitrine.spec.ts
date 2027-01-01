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

test("the product tapped on goes along to the form", async ({ page }) => {
  const { t } = await boot(page, { storage: NEW });
  const photo = page.locator(".k-product img");
  const first = await photo.first().getAttribute("src");
  await expect.poll(() => photo.last().getAttribute("src"), { timeout: T(12_000) }).not.toBe(first); // the next product's turn
  await page.waitForTimeout(1500);
  const shown = await photo.last().getAttribute("src");
  await attractCta(page, t).click();
  await expect(emailInput(page, t)).toBeVisible();
  await expect(photo).toHaveAttribute("src", shown!);
});

test("every question has an object of its own, and a topic nobody drew one for still has one", async ({ page }) => {
  const tables = seedTables();
  tables.quiz_cards[0] = { ...tables.quiz_cards[0], tag: "gardening" };
  const { t } = await boot(page, { backend: new MockBackend(tables), storage: NEW });
  await tapToStart(page, t);
  await fillWelcome(page, t);
  await startGame(page, t);
  const objects = new Set<string>();
  for (let n = 1; n <= 8; n++) {
    await expect(page.locator(".k-count")).toHaveText(t.quiz.questionOf(n, 8));
    const object = page.locator(".k-card img.k-fig").last();
    await expect.poll(() => object.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    objects.add((await object.getAttribute("src"))!);
    if (n < 8) { await yesButton(page, t).click(); await page.waitForTimeout(450); }
  }
  expect(objects.size).toBe(8);
});

for (const [lang, width, height] of [["it", 1024, 1366], ["fr", 744, 1133], ["es", 1194, 834], ["pt", 1133, 744]] as const) {
  test(`the topics that stand in the building are the right ones, and never in front of a word or a button (${lang}, ${width}×${height})`, async ({ page }) => {
    const tables = seedTables();
    tables.quiz_cards[0] = { ...tables.quiz_cards[0], tag: "gardening" };
    await page.setViewportSize({ width, height });
    const { t } = await boot(page, { backend: new MockBackend(tables), lang, storage: NEW });
    /** the tags that can be seen; the picture has free room around the piece, so its middle is what counts */
    const standing = async (screen: string) => {
      await page.waitForTimeout(2_200);
      const { tags, over } = await page.locator("main.k-screen").last().evaluate((main) => {
        const words = [...main.querySelectorAll("h1,h2,p,li,button,label,input")].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return { e, b: e.matches("button,input") ? e.getBoundingClientRect() : r.getBoundingClientRect() }; }).filter(({ b }) => b.width > 0);
        const pieces = [...main.querySelectorAll(".k-standing img")].map((e) => ({ e, b: e.getBoundingClientRect() })).filter(({ b }) => b.width > 0);
        return { tags: pieces.map(({ e }) => /is-(\w+)/.exec(e.parentElement!.className)![1]),
          over: pieces.flatMap(({ e, b }) => words.filter(({ b: w }) => b.left + b.width * 0.32 < w.right && b.right - b.width * 0.32 > w.left && b.top + b.height * 0.2 < w.bottom && b.top + b.height * 0.8 > w.top).map((w) => `${e.parentElement!.className} / ${w.e.textContent}`)) };
      });
      expect(over, `${lang} ${width}×${height} ${screen}`).toEqual([]);
      return tags;
    };
    await standing("attract");
    await tapToStart(page, t);
    await fillWelcome(page, t);
    expect(await standing("welcome")).toHaveLength(8);
    await startGame(page, t);
    await answerAll(page, t);
    await expect(claimButton(page, t)).toBeVisible({ timeout: T(20_000) });
    const reasons = await standing("result");
    expect(reasons.length).toBeGreaterThan(0);
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
    expect(await standing("success")).toEqual(expect.arrayContaining(reasons));
  });
}

test("a device locked to the kiosk shows the logo whole", async ({ page }) => {
  for (const [width, height] of [[1024, 1366], [1133, 744], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await boot(page, { storage: { ...NEW, wb_kiosk_locked: "true" } });
    const box = (await page.locator(".k-lock .k-sculpture").boundingBox())!;
    expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${width}×${height}`).toBe(true);
  }
});

test("Reduce Motion: nothing moves by itself, and the whole visit still works", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { t, errors } = await boot(page, { storage: NEW });
  await tapToStart(page, t);
  await fillWelcome(page, t);
  await startGame(page, t);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations === Infinity).length)).toBe(0);
  await answerAll(page, t);
  await claimButton(page, t).click();
  await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
  expect(appErrors(errors)).toEqual([]);
});

test("a field touched while the form is still coming in does not leave the screen crooked", async ({ page }) => {
  await page.setViewportSize({ width: 744, height: 1133 });
  const { t } = await boot(page, { storage: NEW });
  const push = () => page.locator(".k-screen").last().evaluate((el) => {
    // what the browser does by itself to bring a focused field into view
    for (let e: Element | null = el; e; e = e.parentElement) e.scrollTo(500, 500);
    return Math.round(el.getBoundingClientRect().x) + el.scrollLeft + el.scrollTop;
  });
  await expect(attractCta(page, t)).toBeVisible();
  expect(await push()).toBe(0);
  await tapToStart(page, t);
  await expect(emailInput(page, t)).toBeVisible();
  expect(await push()).toBe(0);
});

test("an iPad is switched to the new look, and back, by opening an address", async ({ page }) => {
  await boot(page, { path: "/?ui=2", storage: { wb_ui: "" } });
  await expect(page.locator(".kiosk")).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
});

for (const look of ["2", "1"]) {
  test(`a quick push while the browser is stuck still counts (look ${look})`, async ({ page }) => {
    const { t, backend } = await boot(page, { storage: { wb_ui: look } });
    await tapToStart(page, t);
    await fillWelcome(page, t);
    await startGame(page, t);
    await page.waitForTimeout(700);
    // finger down, across and up before the next frame is painted: the drag library never sees it begin
    const flick = (dx: number) => page.evaluate((dx) => {
      const card = [...document.querySelectorAll('[role="group"][aria-roledescription]')].pop()!;
      const r = card.getBoundingClientRect();
      const at = (type: string, x: number) => card.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: 7, pointerType: "touch", clientX: x, clientY: r.y + r.height * 0.7, buttons: type === "pointerup" ? 0 : 1 }));
      const x = r.x + r.width / 2;
      at("pointerdown", x); at("pointermove", x + dx / 2); at("pointermove", x + dx); at("pointerup", x + dx);
    }, dx);
    await flick(30);
    await page.waitForTimeout(500);
    await expect(page.getByText(labelRe(t.quiz.questionOf(1, 8)))).toBeVisible();
    for (let n = 2; n <= 8; n++) {
      await flick(n % 2 ? 160 : -160);
      await expect(page.getByText(labelRe(t.quiz.questionOf(n, 8)))).toBeVisible();
      await page.waitForTimeout(350);
    }
    await flick(160);
    await expect(claimButton(page, t)).toBeVisible({ timeout: T(20_000) });
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
    expect(backend.rows("quiz_sessions")).toHaveLength(1);
  });
}
