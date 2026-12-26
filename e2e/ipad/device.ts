// Two ways to hold the same iPad: Safari in Apple's iPad Simulator, driven by Apple's own safaridriver (plain W3C WebDriver
// over HTTP — no dependency), and a local Chromium to rehearse a script on a machine that is not a Mac (IPAD_REHEARSAL=1).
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
    // Safari must have been opened once, by hand so to speak: a session on a Safari that never ran stays on about:blank
    for (let i = 0; i < 5 && !visited(); i++) {
      const r = spawnSync("xcrun", ["simctl", "openurl", udid, url], { timeout: 60_000, encoding: "utf8" });
      console.log(`openurl: ${r.status} ${r.stderr ?? ""}`);
      for (let n = 0; n < 30 && !visited(); n++) await sleep(500);
    }
    console.log(`Safari has opened the kiosk: ${visited()}`);
    screen(udid, "simulator-warm");
    await sleep(8_000);
    const port = 4460;
    const driver = spawn("safaridriver", ["-p", String(port)], { stdio: "inherit" });
    const root = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 40; i++) { try { await fetch(`${root}/status`); break; } catch { await sleep(500); } }
    const capabilities = { alwaysMatch: { browserName: "Safari", platformName: "iOS", "safari:useSimulator": true, "safari:deviceUDID": udid } };
    let last = "";
    for (let i = 0; i < 4; i++) {
      const res = await fetch(`${root}/session`, { method: "POST", body: JSON.stringify({ capabilities }), signal: AbortSignal.timeout(180_000) }).catch((e: Error) => e);
      if (res instanceof Error) last = res.message;
      else {
        const { value } = await res.json() as { value: { sessionId?: string; capabilities?: unknown } };
        if (value.sessionId) { console.log("session", JSON.stringify(value.capabilities)); return new SimulatorSafari(`${root}/session/${value.sessionId}`, driver, udid); }
        last = JSON.stringify(value);
      }
      console.log(`safaridriver, attempt ${i + 1}: ${last}`);
      await sleep(5_000);
    }
    driver.kill();
    throw new Error(`safaridriver opened no session: ${last}`);
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(this.base + path, { method, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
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
  tap = async (body: string, ...args: unknown[]) => {
    const id = await this.find(body, args);
    if (id) await this.call("POST", `/element/${id}/click`, {});
    return !!id;
  };
  type = async (body: string, text: string, ...args: unknown[]) => {
    const id = await this.find(body, args);
    if (!id) throw new Error("nothing to type into");
    await this.call("POST", `/element/${id}/value`, { text });
  };
  swipe = async (from: Point, to: Point, ms = 260) => {
    const at = (p: Point, duration: number) => ({ type: "pointerMove", duration, origin: "viewport", x: Math.round(p.x), y: Math.round(p.y) });
    const steps = 6;
    const moves = Array.from({ length: steps }, (_, i) => at({ x: from.x + ((to.x - from.x) * (i + 1)) / steps, y: from.y + ((to.y - from.y) * (i + 1)) / steps }, Math.round(ms / steps)));
    await this.call("POST", "/actions", { actions: [{ type: "pointer", id: "finger", parameters: { pointerType: "touch" }, actions: [at(from, 0), { type: "pointerDown", button: 0 }, ...moves, { type: "pointerUp", button: 0 }] }] });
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
