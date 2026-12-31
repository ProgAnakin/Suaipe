import type { Page } from "@playwright/test";
import fs from "node:fs";

// Films the real app frame by frame. Between two frames the page's time stands still: timers and requestAnimationFrame
// through Playwright's clock, CSS and Web Animations by hand. The film is therefore smooth however slow the machine is.

/** Before the page opens: framer-motion must animate in JavaScript (the clock drives it), and the clock must be ours. */
export async function prepareFilm(page: Page) {
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;
    delete (Element.prototype as { animate?: unknown }).animate;
    (Node.prototype as unknown as { animate: unknown }).animate = animate;
  });
  await page.clock.install();
}

export class Recorder {
  private n = 0;
  private clip?: { x: number; y: number; width: number; height: number };
  /** `every` = keep one frame out of so many (the page still moves at `fps`); `around` = film only this element, with some room. */
  constructor(private page: Page, private dir: string, private fps = 30, private every = 1, private around?: { selector: string; top: number; side: number; bottom: number }) {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
  }

  async freeze() {
    const now = await this.page.evaluate(() => Date.now());
    await this.page.clock.pauseAt(now + 200);
  }

  private advanceCss(dt: number) {
    return this.page.evaluate((dt) => {
      type Held = Animation & { held?: number };
      for (const a of document.getAnimations() as Held[]) {
        if (a.playState === "finished" || a.playState === "idle") continue;
        if (a.held === undefined) {
          a.pause();
          const at = Number(a.currentTime ?? 0);
          a.held = at > dt * 1.5 ? 0 : at;
          a.currentTime = a.held;
          continue;
        }
        a.held += dt;
        if (a.held >= Number(a.effect?.getComputedTiming().endTime ?? Infinity)) a.finish();
        else a.currentTime = a.held;
      }
    }, dt);
  }

  async run(seconds: number) {
    const dt = 1000 / this.fps;
    for (let i = 0; i < Math.round(seconds * this.fps); i++) {
      await this.page.clock.runFor(Math.round(dt));
      await this.advanceCss(dt);
      if (this.n % this.every === 0) {
        if (this.around && !this.clip) {
          const { selector, top, side, bottom } = this.around;
          const box = (await this.page.locator(selector).last().boundingBox())!;
          this.clip = { x: Math.round(box.x) - side, y: Math.round(box.y) - top, width: Math.round(box.width) + side * 2, height: Math.round(box.height) + top + bottom };
        }
        await this.page.screenshot({ path: `${this.dir}/${String(this.n / this.every).padStart(4, "0")}.jpg`, type: "jpeg", quality: 93, clip: this.clip });
      }
      this.n++;
    }
  }
}
