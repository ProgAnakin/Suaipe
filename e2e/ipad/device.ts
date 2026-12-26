// Two ways to hold the same iPad: Safari in Apple's iPad Simulator, driven by Apple's own safaridriver (plain W3C WebDriver
// over HTTP — no dependency), and a local Chromium to rehearse a script on a machine that is not a Mac (no IPAD_UDID).
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { writeFileSync } from "node:fs";
import { chromium, type Browser, type ElementHandle, type Page } from "@playwright/test";

export interface Point { x: number; y: number }
export interface Device {
  go(url: string): Promise<void>;
  /** run `body` (the inside of a function) in the page; its arguments are `arguments[0]…` */
  run<T>(body: string, ...args: unknown[]): Promise<T>;
  /** like `run`, for a body that returns an element: tap it. False when there is none. */
  tap(body: string, ...args: unknown[]): Promise<boolean>;
  type(body: string, text: string, ...args: unknown[]): Promise<void>;
  /** one finger, from here to there */
  swipe(from: Point, to: Point, ms?: number): Promise<void>;
  shot(path: string): Promise<void>;
  close(): Promise<void>;
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const ELEMENT = "element-6066-11e4-a52e-4f735466cecf";

/** the whole glass — Safari's own bars and any system notice included, which a WebDriver screenshot leaves out */
export const screen = (udid: string, name: string) => { spawnSync("xcrun", ["simctl", "io", udid, "screenshot", `ipad-results/${name}.png`], { timeout: 30_000 }); };

class SimulatorSafari implements Device {
  constructor(private base: string, private driver: ChildProcess, private udid: string) {}

  static async open(udid: string, url: string, visited: () => boolean): Promise<SimulatorSafari> {
    const simctl = (...args: string[]) => spawnSync("xcrun", ["simctl", ...args], { timeout: 60_000, encoding: "utf8" });
    const port = 4460, root = `http://127.0.0.1:${port}`;
    const capabilities = { alwaysMatch: { browserName: "Safari", platformName: "iOS", "safari:useSimulator": true, "safari:deviceUDID": udid } };
    let last = "";
    // On a hosted Mac the first session is slow and may never come: every attempt starts from a fresh Safari and a fresh driver.
    for (let i = 1; i <= 6; i++) {
      if (i > 1) simctl("terminate", udid, "com.apple.mobilesafari");
      const opened = simctl("openurl", udid, url); // a light page: Safari must be up before anybody asks for it
      for (let n = 0; n < 60 && !visited(); n++) await sleep(500);
      await sleep(i > 1 ? 15_000 : 5_000);
      const driver = spawn("safaridriver", ["-p", String(port)], { stdio: "inherit" });
      for (let n = 0; n < 40; n++) { try { await fetch(`${root}/status`); break; } catch { await sleep(500); } }
      const res = await fetch(`${root}/session`, { method: "POST", body: JSON.stringify({ capabilities }), signal: AbortSignal.timeout(100_000) }).catch((e: Error) => e);
      if (res instanceof Error) last = res.message;
      else {
        const { value } = await res.json() as { value: { sessionId?: string; message?: string } };
        if (value.sessionId) { console.log(`session on attempt ${i}`); const safari = new SimulatorSafari(`${root}/session/${value.sessionId}`, driver, udid); await safari.calibrate(url); return safari; }
        last = value.message ?? "";
      }
      console.log(`safaridriver, attempt ${i} (openurl ${opened.status} ${opened.stderr ?? ""}, page asked for: ${visited()}): ${last}`);
      driver.kill("SIGKILL");
      await sleep(1_000);
    }
    screen(udid, "simulator-no-session");
    throw new Error(`safaridriver opened no session: ${last}`);
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    // a fresh connection each time: safaridriver closes the idle ones, and a command sent at that moment is lost
    const res = await fetch(this.base + path, { method, headers: { connection: "close" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
    const { value } = await res.json() as { value: T & { error?: string; message?: string } };
    if (!res.ok) throw new Error(`WebDriver ${method} ${path}: ${value?.error} ${value?.message}`);
    return value;
  }
  /** Safari answers "navigated" while the old page can still be the one in front: wait for the new one, and ask again if it never comes. */
  go = async (url: string) => {
    let at = "";
    for (let i = 0; i < 4; i++) {
      await this.call("POST", "/url", { url });
      for (let n = 0; n < 25; n++) {
        at = await this.run<string>("return location.origin + ' ' + document.readyState + ' ' + location.href + ' ' + document.title");
        if (at.startsWith(`${new URL(url).origin} complete`)) return;
        await sleep(200);
      }
      console.log(`not there yet: ${at}`);
    }
    screen(this.udid, "simulator-failed-to-open");
    throw new Error(`Safari did not open ${url}: ${at}`);
  };
  run = <T>(script: string, ...args: unknown[]) => this.call<T>("POST", "/execute/sync", { script, args });
  private find = async (body: string, args: unknown[]) => (await this.run<Record<string, string> | null>(body, ...args))?.[ELEMENT];
  /** Safari counts the finger from below its toolbar or from the top of the glass, depending on the version: measured once. */
  private shift: Point = { x: 0, y: 0 };
  async calibrate(url: string) {
    await this.go(url);
    await this.run(`window.__ev = []; document.body.style.cssText = "margin:0;height:100vh;touch-action:none";
      for (const t of ["pointerdown","pointermove","pointerup","pointercancel","click"]) addEventListener(t, (e) => __ev.push([t, Math.round(e.clientX), Math.round(e.clientY), Math.round(e.timeStamp)]), true);`);
    const events = () => this.run<Array<[string, number, number, number]>>("return __ev.splice(0)");
    const at = { x: 300, y: 400 };
    await this.finger([{ ...at, duration: 0 }]);
    await sleep(700);
    const tapped = await events();
    console.log("finger at 300,400:", JSON.stringify(tapped));
    const down = tapped.find((e) => e[0] === "pointerdown");
    if (down) this.shift = { x: at.x - down[1], y: at.y - down[2] };
    await this.swipe(at, { x: 520, y: 408 });
    await sleep(500);
    console.log("swipe 300 → 520:", JSON.stringify(await events()));
  }
  private finger = (path: Array<Point & { duration: number }>) => {
    const move = (p: Point & { duration: number }) => ({ type: "pointerMove", duration: p.duration, origin: "viewport", x: Math.round(p.x + this.shift.x), y: Math.round(p.y + this.shift.y) });
    return this.call("POST", "/actions", { actions: [{ type: "pointer", id: "finger", parameters: { pointerType: "touch" }, actions: [move(path[0]), { type: "pointerDown", button: 0 }, { type: "pause", duration: 40 }, ...path.slice(1).map(move), { type: "pointerUp", button: 0 }] }] })
      .then(() => this.call("DELETE", "/actions")); // the lifting of the finger waits for the next command: without this one, every tap is a long press
  };
  /** A real touch in the middle of the element. True only if the page heard a click: a touch that got lost is simply tried again. */
  tap = async (body: string, ...args: unknown[]) => {
    const at = await this.run<Point | null>(`const e = (function () { ${body} }).apply(null, arguments); if (!e) return null;
      window.__heard = false; addEventListener("click", () => { window.__heard = true; }, { capture: true, once: true });
      const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };`, ...args);
    if (!at) return false;
    if (at.y > await this.run<number>("return visualViewport.height + visualViewport.offsetTop")) { // under the keyboard: a person puts it away first
      console.log(`${Math.round(at.y)} is under the keyboard`);
      await this.run("document.activeElement.blur()");
      await sleep(700);
      return false;
    }
    await this.finger([{ ...at, duration: 0 }]);
    for (let i = 0; i < 8; i++) { if (await this.run<boolean>("return window.__heard !== false")) return true; await sleep(100); }
    console.log(`a touch at ${Math.round(at.x)},${Math.round(at.y)} was not heard`);
    return false;
  };
  type = async (body: string, text: string, ...args: unknown[]) => {
    const id = await this.find(body, args);
    if (!id) throw new Error("nothing to type into");
    const written = async () => (await this.run<string>("return arguments[0].value", { [ELEMENT]: id })) === text;
    const focused = () => this.run<boolean>("return document.activeElement === arguments[0]", { [ELEMENT]: id });
    for (let i = 0; i < 3 && !(await focused()); i++) await this.tap(body, ...args);
    // three ways to type, from the most to the least like fingers on the iPad's keyboard: this driver does not manage the first ones everywhere
    await this.call("POST", `/element/${id}/value`, { text }).catch((e: Error) => console.log(`value: ${e.message}`));
    await sleep(200);
    if (await written()) return;
    await this.call("POST", "/actions", { actions: [{ type: "key", id: "keys", actions: [...text].flatMap((value) => [{ type: "keyDown", value }, { type: "keyUp", value }]) }] }).catch((e: Error) => console.log(`keys: ${e.message}`));
    await sleep(200);
    if (await written()) return void console.log("typed with keys");
    await this.run("arguments[0].focus(); document.execCommand('selectAll'); document.execCommand('insertText', false, arguments[1]);", { [ELEMENT]: id }, text);
    console.log(`typed as text, focused: ${await focused()}`);
  };
  swipe = async (from: Point, to: Point, ms = 260) => {
    const steps = 6;
    await this.finger([{ ...from, duration: 0 }, ...Array.from({ length: steps }, (_, i) => ({ x: from.x + ((to.x - from.x) * (i + 1)) / steps, y: from.y + ((to.y - from.y) * (i + 1)) / steps, duration: Math.round(ms / steps) }))]);
  };
  shot = async (path: string) => writeFileSync(path, Buffer.from(await this.call<string>("GET", "/screenshot"), "base64"));
  close = async () => { await this.call("DELETE", "").catch(() => {}); this.driver.kill(); };
}

class Rehearsal implements Device {
  constructor(private browser: Browser, private page: Page) {}
  static async open(): Promise<Rehearsal> {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const context = await browser.newContext({ viewport: { width: 834, height: 1120 }, hasTouch: true });
    return new Rehearsal(browser, await context.newPage());
  }
  go = async (url: string) => { await this.page.goto(url, { waitUntil: "load" }); };
  private static wrap = ([body, args]: [string, unknown[]]) => (new Function(body) as (...a: unknown[]) => unknown)(...args);
  run = async <T>(body: string, ...args: unknown[]) => await this.page.evaluate(Rehearsal.wrap, [body, args] as [string, unknown[]]) as T;
  private find = async (body: string, args: unknown[]) => (await this.page.evaluateHandle(Rehearsal.wrap, [body, args] as [string, unknown[]])).asElement() as ElementHandle | null;
  tap = async (body: string, ...args: unknown[]) => { const el = await this.find(body, args); await el?.click(); return !!el; };
  type = async (body: string, text: string, ...args: unknown[]) => { const el = await this.find(body, args); if (!el) throw new Error("nothing to type into"); await el.type(text); };
  swipe = async (from: Point, to: Point) => { const m = this.page.mouse; await m.move(from.x, from.y); await m.down(); await m.move(to.x, to.y, { steps: 10 }); await m.up(); };
  shot = async (path: string) => { await this.page.screenshot({ path }); };
  close = () => this.browser.close();
}

/** `visited` = the server has been asked for the page: Safari really runs. */
export const openDevice = (url: string, visited: () => boolean): Promise<Device> =>
  process.env.IPAD_UDID ? SimulatorSafari.open(process.env.IPAD_UDID, url, visited) : Rehearsal.open();
