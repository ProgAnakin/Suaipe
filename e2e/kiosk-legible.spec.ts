import { test, expect, type Page } from "@playwright/test";
import { translations, type Lang } from "../src/i18n/translations";
import { answerAll, attractCta, boot, claimButton, emailInput, fillWelcome, restartButton, startGame, tapToStart, yesButton, T } from "./support/kiosk";

// The new look sets words beside cut-out products, glass objects, a form and a ticket: here no line of text may lie under or across
// one of them. In every language, on every iPad, on the home screen and in Safari, whose bars take 86 px of the height: that is
// where an iPad mini hid the form's second line behind its card (seen on Apple's simulator, e2e/ipad).

test.use({ serviceWorkers: "block" });
test.describe.configure({ timeout: T(120_000) });

const SCREENS: Array<[number, number]> = [[1024, 1366], [834, 1194], [820, 1180], [810, 1080], [744, 1133]];
const SIZES = SCREENS.flatMap(([w, h]) => [[w, h], [w, h - 86], [h, w], [h, w - 86]]);

/** The lines of text that something solid touches: a picture where it is opaque, or a card or button they are not part of. */
const covered = (page: Page) => page.evaluate(async () => {
  const screen = [...document.querySelectorAll(".k-frame:not(.is-leaving) .k-screen")].pop()!;
  const pictures = await Promise.all([...screen.querySelectorAll<HTMLImageElement>(".k-product img, .k-item img, .k-fig")].map(async (img) => {
    await img.decode();
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [img.naturalWidth, img.naturalHeight];
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const r = img.getBoundingClientRect();
    const scale = Math.min(r.width / canvas.width, r.height / canvas.height); // object-fit: contain
    const [left, top] = [r.x + (r.width - canvas.width * scale) / 2, r.y + (r.height - canvas.height * scale) / 2];
    return (x: number, y: number) => {
      const [px, py] = [Math.floor((x - left) / scale), Math.floor((y - top) / scale)];
      return px >= 0 && py >= 0 && px < canvas.width && py < canvas.height && data[(py * canvas.width + px) * 4 + 3] > 90;
    };
  }));
  const solids = [...screen.querySelectorAll(".k-form, .k-ticket, .k-niche, .k-cta, .k-coupon, .k-bell, .k-answer")];
  const bad: string[] = [];
  const walker = document.createTreeWalker(screen, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement!;
    if (!node.textContent!.trim() || !parent.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.width < 2) continue;
      const box = solids.find((s) => { const b = s.getBoundingClientRect(); return !s.contains(parent) && r.right > b.x + 1 && r.x < b.right - 1 && r.bottom - 4 > b.y && r.y + 4 < b.bottom; });
      let hits = 0;
      for (let x = r.x; x <= r.right; x += 2) for (let y = r.y + r.height * 0.2; y <= r.bottom - r.height * 0.2; y += 3) if (pictures.some((p) => p(x, y))) hits++;
      if (box || hits) bad.push(`"${node.textContent!.trim().slice(0, 40)}" ${box ? `under .${box.className}` : `across a picture (${hits})`}`);
    }
  }
  return [...new Set(bad)];
});

/** Every size, one after the other, and what was found on it. */
const look = async (page: Page, name: string, wrong: string[]) => {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(120);
    wrong.push(...(await covered(page)).map((line) => `${name} ${width}×${height}: ${line}`));
  }
};

// the eight places, in the language with the longest "question 1 of 8"
for (const [from, to] of [[1, 4], [5, 8]]) {
  test(`questions ${from} to ${to}: no word lies across the object that stands in the place`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const { t } = await boot(page, { lang: "fr", storage: { wb_ui: "2" } });
    const wrong: string[] = [];
    await tapToStart(page, t);
    await fillWelcome(page, t);
    await startGame(page, t);
    for (let n = 1; n <= to; n++) {
      await expect(page.locator(".k-count")).toHaveText(t.quiz.questionOf(n, 8));
      await page.waitForTimeout(500);
      if (n >= from) await look(page, `question ${n}`, wrong);
      if (n < to) await yesButton(page, t).click();
    }
    expect(wrong).toEqual([]);
  });
}

for (const lang of Object.keys(translations) as Lang[]) {
  test(`${lang}: no word lies under a card or across a product, on any iPad, in Safari or on the home screen`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const { t } = await boot(page, { lang, storage: { wb_ui: "2" } });
    const wrong: string[] = [];
    await expect(attractCta(page, t)).toBeVisible();
    await look(page, "attract", wrong);
    await tapToStart(page, t);
    await expect(emailInput(page, t)).toBeVisible();
    await page.waitForTimeout(400);
    await look(page, "welcome", wrong);
    await fillWelcome(page, t);
    await startGame(page, t);
    await answerAll(page, t);
    await expect(claimButton(page, t)).toBeVisible({ timeout: T(20_000) });
    await page.waitForTimeout(400);
    await look(page, "result", wrong);
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
    await page.waitForTimeout(400);
    await look(page, "thanks", wrong);
    expect(wrong).toEqual([]);
  });
}
