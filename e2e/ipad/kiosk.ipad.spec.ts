// The kiosk as a customer meets it on an iPad: real Safari of iPadOS (Apple's simulator), the production build under the
// production security headers, every animation at full. What a simulator cannot say: the feel of the glass, the real speed of
// an old iPad, the sound in a shop. See device.ts for the browser and server.ts for the backend.
import { mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { expect, test } from "@playwright/test";
import { translations, type Lang } from "../../src/i18n/translations";
import { MockBackend } from "../support/mock-backend";
import { openDevice, screen, sleep, type Device, type Point } from "./device";
import { serve, type Kiosk } from "./server";

const OUT = "ipad-results";
const VISITOR = { first: "Marina", last: "Costa", email: "marina.costa@example.com" };
const words = (s: string) => s.match(/[\p{L}\p{N}]+/gu)!.join("[^\\p{L}\\p{N}]+");

let device: Device;
let kiosk: Kiosk;
let backend: MockBackend;

/** The visible, unobstructed button that says `label`. */
const BUTTON = `const re = new RegExp(arguments[0], "iu");
  return [...document.querySelectorAll("button,[role=button]")].find((b) => {
    const r = b.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return r.width && !b.disabled && re.test((b.getAttribute("aria-label") || "") + " " + b.innerText) && at && (b.contains(at) || at.contains(b));
  }) || null;`;
const FIELD = `return [...document.querySelectorAll("input")].find((i) => i.placeholder === arguments[0]) || null;`;
const CARD = `const c = [...document.querySelectorAll('[role=group][aria-label]')].pop(); if (!c) return null;
  const r = c.getBoundingClientRect(); return { text: c.getAttribute("aria-label"), x: r.x + r.width / 2, y: r.y + r.height / 2 };`;

async function until<T>(what: string, check: () => Promise<T | null | undefined | false>, ms = 20_000): Promise<T> {
  const start = Date.now();
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() - start > ms) {
      if (process.env.IPAD_UDID) screen(process.env.IPAD_UDID, `glass-${what.replace(/\W+/g, "-")}`);
      // a lost session has no picture to give: say so beside what was waited for, not instead of it
      const lost = await device.shot(`${OUT}/failed-${what.replace(/\W+/g, "-")}.png`).then(() => "", (e: Error) => ` (and Safari is gone: ${e.message})`);
      throw new Error(`waited ${ms} ms for: ${what}${lost}`);
    }
    await sleep(120);
  }
}
const press = (label: string, ms?: number) => until(`button "${label}"`, () => device.tap(BUTTON, words(label)), ms);
const shows = (label: string, ms?: number) => until(`"${label}" on screen`, () => device.run<boolean>(BUTTON.replace("return [", "return !![").replace("|| null", ""), words(label)), ms);

/** Nothing sticks out, nothing is shifted, nothing broken is written, and what must be pressed next is on the glass. */
async function wellPlaced(where: string, label?: string) {
  const p = await device.run<{ over: number; moved: string[]; text: string; button: null | { top: number; bottom: number; left: number; right: number }; w: number; h: number }>(`
    const re = arguments[0] && new RegExp(arguments[0], "iu");
    const b = re && [...document.querySelectorAll("button")].find((b) => b.getBoundingClientRect().width && re.test(b.innerText));
    const r = b && b.getBoundingClientRect();
    return { w: innerWidth, h: innerHeight, over: document.documentElement.scrollWidth - innerWidth, text: document.body.innerText,
      moved: [document.scrollingElement, ...document.querySelectorAll(".kiosk,.k-screen,.k-room")].filter((e) => e.scrollLeft).map((e) => e.className + ":" + e.scrollLeft),
      button: r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null };`, label ? words(label) : null);
  expect.soft(p.over, `${where}: wider than the screen`).toBeLessThanOrEqual(0);
  expect.soft(p.moved, `${where}: scrolled sideways`).toEqual([]);
  expect.soft(p.text, `${where}: broken text`).not.toMatch(/\bundefined\b|\bNaN\b|\[object Object\]|\{\{|\$\{/);
  if (label) {
    expect.soft(p.button, `${where}: "${label}" exists`).not.toBeNull();
    if (p.button) expect.soft(p.button.top >= 0 && p.button.left >= 0 && p.button.right <= p.w + 1 && p.button.bottom <= p.h + 1, `${where}: "${label}" fits ${p.w}×${p.h}: ${JSON.stringify(p.button)}`).toBe(true);
  }
}

/** Every animation frame from here to `framesEnd`: how long the screen stood still at worst. */
const framesStart = () => device.run(`const f = (window.__frames = { on: true, last: performance.now(), gaps: [] });
  const tick = (t) => { f.gaps.push(t - f.last); f.last = t; if (f.on) requestAnimationFrame(tick); }; requestAnimationFrame(tick);`);
async function framesEnd(where: string) {
  const gaps = (await device.run<number[]>("window.__frames.on = false; return window.__frames.gaps.slice(1);")).sort((a, b) => a - b);
  if (gaps.length) console.log(`frames · ${where}: ${gaps.length} frames, median ${gaps[gaps.length >> 1].toFixed(1)} ms, 95% under ${gaps[Math.floor(gaps.length * 0.95)].toFixed(0)} ms, longest ${gaps[gaps.length - 1].toFixed(0)} ms`);
}

async function open(look: "1" | "2", lang: Lang) {
  await device.go(`${kiosk.url}/__blank`);
  await device.run(`localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(arguments[0])) localStorage.setItem(k, v);`, { wb_store_id: "milano", wb_lang: lang, wb_ui: look });
  await device.go(kiosk.url);
  await shows(translations[lang].splash.tap);
}

async function fillForm(lang: Lang, shot?: string) {
  const t = translations[lang].welcome;
  await until("first name", () => device.run<boolean>(FIELD.replace("return ", "return !!").replace("|| null", ""), t.firstName));
  await device.type(FIELD, VISITOR.first, t.firstName);
  await device.type(FIELD, VISITOR.last, t.lastName);
  await device.type(FIELD, VISITOR.email, t.emailPlaceholder);
  if (shot && process.env.IPAD_UDID) screen(process.env.IPAD_UDID, `${shot}-2-typing`); // the whole glass: the keyboard is not part of the page
  expect(await device.run(`return document.querySelector("input[type=checkbox]").checked`), "the consent arrives unticked").toBe(false);
  expect(await device.run("return [...document.querySelectorAll('input:not([type=checkbox])')].map((i) => i.value)")).toEqual([VISITOR.first, VISITOR.last, VISITOR.email]);
  await until("consent ticked", async () => (await device.run<boolean>(`return document.querySelector("input[type=checkbox]").checked`)) || (await device.tap(`return document.querySelector("input[type=checkbox]")`), false));
}

/** Eight cards, odd ones with the finger and even ones with the buttons. */
async function answer(lang: Lang, shot?: string) {
  const t = translations[lang];
  let asked = 0;
  const took: string[] = []; // how long each card kept the test waiting, and whether its object was the live one
  for (let i = 0; i < 8; i++) {
    const since = Date.now();
    const card = await until(`card ${i + 1}`, () => device.run<(Point & { text: string }) | null>(CARD));
    asked++;
    const yes = i % 3 !== 0;
    if (i === 1) await wellPlaced("quiz", t.swipe.yes);
    if (shot) await device.shot(`${OUT}/${shot}-3-quiz-${i + 1}.png`);
    const pictured = Date.now() - since;
    const live = await device.run<boolean>("return !!document.querySelector('.is-rigged canvas')");
    if (i % 2) await press(yes ? t.swipe.yes : t.swipe.no);
    else await device.swipe(card, { x: card.x + (yes ? 260 : -260), y: card.y + 8 });
    await until(`card ${i + 1} gone`, async () => (await device.run<{ text: string } | null>(CARD))?.text !== card.text);
    took.push(`${((Date.now() - since) / 1000).toFixed(1)}${live ? " live" : ""}${shot ? ` (picture ${(pictured / 1000).toFixed(1)})` : ""}`);
    await sleep(500);
  }
  console.log(`seconds per card: ${took.join(" · ")}`);
  return asked;
}

async function start(lang: Lang) {
  const t = translations[lang];
  await press(t.welcome.cta);
  await until("the quiz", async () => (await device.run(CARD)) !== null);
  await sleep(700);
  // the "how does it work" notice, when there is one: a touch while it is still arriving may be lost
  await until("the notice gone", async () => !(await device.run(BUTTON, words(t.tutorial.ready))) || (await device.tap(BUTTON, words(t.tutorial.ready)), false));
  await sleep(500);
}

/** What went wrong in the page. The ResizeObserver line is the browser saying "next frame", not an error of anybody's. */
const errors = async () => (await device.run<string[]>("return window.__errors;")).filter((e) => !e.includes("ResizeObserver loop"));
const leads = () => backend.rows("quiz_sessions");

test.beforeAll(async () => {
  test.setTimeout(1_200_000);
  mkdirSync(OUT, { recursive: true });
  backend = new MockBackend();
  kiosk = await serve("dist", 4317, backend) /* not any port: browsers refuse some, Safari 4190 among them */;
  device = await openDevice(`${kiosk.url}/__blank`, () => kiosk.hits() > 0);
});
test.afterAll(async () => { await device?.close(); kiosk?.close(); });
test.beforeEach(() => { kiosk.online(true); backend.rows("quiz_sessions").length = 0; backend.rows("quiz_funnel_events").length = 0; });

test("cards this Safari paints", async () => {
  await device.go(`${kiosk.url}/__lab`);
  await sleep(2_500);
  await device.shot(`${OUT}/lab.png`);
});

for (const [look, name, lang] of [["2", "new", "pt"], ["1", "old", "it"]] as const) {
  test(`${name} look: a whole visit, with the finger and with the buttons`, async () => {
    const t = translations[lang];
    // only when asked for: filming and the live 3D icons together hold the driver up for half a minute while the page itself runs at 17 ms a picture
    const film = process.env.IPAD_UDID && process.env.IPAD_FILM ? spawn("xcrun", ["simctl", "io", process.env.IPAD_UDID, "recordVideo", "--codec=h264", "--force", `${OUT}/${name}.mov`], { stdio: "ignore" }) : null;
    try {
      await open(look, lang);
      console.log("safari:", await device.run("return navigator.userAgent + ' · ' + innerWidth + '×' + innerHeight + ' @' + devicePixelRatio + ' · reduced motion ' + matchMedia('(prefers-reduced-motion: reduce)').matches"));
      await sleep(2_500);
      await wellPlaced("attract", t.splash.tap);
      await device.shot(`${OUT}/${name}-1-attract.png`);
      await framesStart();
      await press(t.splash.tap);
      await sleep(1_600);
      await framesEnd("attract → form");
      await device.shot(`${OUT}/${name}-2-form-arrived.png`);
      await fillForm(lang, name);
      const eye = await device.run<{ seen: number; bottom: number }>(`const r = document.activeElement.getBoundingClientRect(); return { seen: visualViewport.height + visualViewport.offsetTop, bottom: r.bottom };`);
      console.log(`keyboard: ${JSON.stringify(eye)}`);
      await wellPlaced("form", t.welcome.cta);
      await device.shot(`${OUT}/${name}-2-form.png`);
      await start(lang);
      await framesStart();
      expect(await answer(lang, name)).toBe(8);
      await framesEnd("eight cards");
      await shows(t.result.cta);
      await sleep(2_500);
      await wellPlaced("result", t.result.cta);
      await device.shot(`${OUT}/${name}-4-result.png`);
      await framesStart();
      await press(t.result.cta);
      await shows(t.success.restart);
      await sleep(2_500);
      await framesEnd("claim → thanks");
      await wellPlaced("thanks", t.success.restart);
      await device.shot(`${OUT}/${name}-5-thanks.png`);

      expect(leads()).toHaveLength(1);
      expect(leads()[0]).toMatchObject({ email: VISITOR.email, nome: VISITOR.first, language: lang, store_id: "milano" });
      expect(leads()[0].consent_given_at).toBeTruthy();
      await until("the funnel", async () => backend.rows("quiz_funnel_events").length >= 3);
      expect(backend.rows("quiz_funnel_events").map((e) => e.event_type).sort()).toEqual(["claimed", "quiz_started", "result_shown"]);

      await press(t.success.restart);
      await shows(t.splash.tap);
      await press(t.splash.tap);
      await sleep(1_500);
      expect(await device.run(`return [...document.querySelectorAll("input:not([type=checkbox])")].map((i) => i.value).join("")`), "the next customer finds an empty form").toBe("");
      expect(await errors()).toEqual([]);
    } finally { if (film) { film.kill("SIGINT"); await new Promise((r) => { film.on("exit", r); setTimeout(r, 15_000); }); } }
  });

  test(`${name} look: the shop loses its connection at the last tap, and the contact still arrives once`, async () => {
    const t = translations[lang];
    await open(look, lang);
    await press(t.splash.tap);
    await fillForm(lang);
    await start(lang);
    await answer(lang);
    await shows(t.result.cta);
    await sleep(1_500);
    kiosk.online(false);
    await press(t.result.cta);
    await shows(t.success.restart, 60_000);
    expect(leads()).toHaveLength(0);
    kiosk.online(true);
    await until("the contact delivered", async () => leads().length > 0, 90_000);
    await sleep(3_000);
    expect(leads()).toHaveLength(1);
  });
}

test("the address with ?ui=2 dresses this iPad, survives a restart, and ?ui=1 undresses it", async () => {
  await open("1", "it");
  await device.run(`localStorage.removeItem("wb_ui")`);
  const isNew = () => device.run<boolean>(`return !!document.querySelector(".kiosk")`);
  const cta = translations.it.splash.tap;
  await device.go(`${kiosk.url}/?ui=2`); await shows(cta);
  expect(await isNew()).toBe(true);
  expect(await device.run("return location.search")).toBe("");
  await device.go(kiosk.url); await shows(cta);
  expect(await isNew()).toBe(true);
  await device.go(`${kiosk.url}/?ui=1`); await shows(cta);
  expect(await isNew()).toBe(false);
});

test("new look: every language fits, from the form to the thank-you", async () => {
  for (const lang of ["it", "en", "es", "fr"] as const) {
    const t = translations[lang];
    await open("2", lang);
    await sleep(1_200);
    await wellPlaced(`${lang} attract`, t.splash.tap);
    await press(t.splash.tap);
    await fillForm(lang);
    await wellPlaced(`${lang} form`, t.welcome.cta);
    await start(lang);
    await answer(lang);
    await shows(t.result.cta);
    await sleep(2_000);
    await wellPlaced(`${lang} result`, t.result.cta);
    await press(t.result.cta);
    await shows(t.success.restart);
    await sleep(2_000);
    await wellPlaced(`${lang} thanks`, t.success.restart);
    expect(await errors()).toEqual([]);
  }
  expect(leads()).toHaveLength(4);
});
