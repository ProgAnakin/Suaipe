import { test, expect, type Locator, type Page } from "@playwright/test";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { MockBackend } from "./support/mock-backend";
import { HERO_ANSWERS, demoLeads, demoTables, demoVisits } from "./support/demo-data";
import { answerAll, attractCta, boot, claimButton, fillWelcome, restartButton, startGame, tapToStart } from "./support/kiosk";
import { openPlace, signInAs } from "./support/staff";
import { buildEmail, fillTemplate } from "../supabase/functions/on-session-created/email";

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
const BASE = "http://127.0.0.1:4180", ANA = { first: "Ana", last: "Souza", email: "ana.souza@example.com" }, CODE = "SUP-9B6E622A05";
const MAIL = {
  pt: ["Encontramos o seu match!", "Oito respostas, um produto. Venha experimentar aqui na loja.", "Sua loja"],
  it: ["Abbiamo trovato il tuo match!", "Otto risposte, un prodotto. Vieni a provarlo qui in negozio.", "Il tuo negozio"],
  en: ["We found your match!", "Eight answers, one product. Come and try it here in the shop.", "Your shop"],
};

test.use({ serviceWorkers: "block" });
test.describe.configure({ timeout: 280_000 });

const open = (browser: import("@playwright/test").Browser, width: number, height: number, deviceScaleFactor: number) => browser.newPage({ viewport: { width, height }, deviceScaleFactor, baseURL: BASE, serviceWorkers: "block" });
/** the rectangle that holds these parts of a screen */
const cut = async (page: Page, path: string, parts: Locator[], [x0, y0, x1, y1] = [0, 0, 0, 0]) => {
  const b = await Promise.all(parts.map(async (p) => (await p.boundingBox())!));
  const [l, t, r, d] = [Math.min(...b.map((i) => i.x)) + x0, Math.min(...b.map((i) => i.y)) + y0, Math.max(...b.map((i) => i.x + i.width)) + x1, Math.max(...b.map((i) => i.y + i.height)) + y1];
  await page.screenshot({ path, clip: { x: l, y: t, width: r - l, height: d - t }, omitBackground: true });
};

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
    for (const [name, from, to] of [["quiz1", 0, 0], ["quiz2", 0, 1], ["quiz5", 1, 4]] as const) {
      if (to > from) await answerAll(page, t, HERO_ANSWERS.slice(from, to));
      await expect(page.locator(".k-count")).toHaveText(t.quiz.questionOf(to + 1, 8));
      await page.waitForTimeout(2_300);
      await shot(name);
    }
    await answerAll(page, t, HERO_ANSWERS.slice(4));
    await expect(claimButton(page, t)).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(3_500);
    await shot("result");
    // what the result gives, without its room: the reasons and the coupon
    const bare = await page.addStyleTag({ content: "html,body,.kiosk::before,body *:not(.k-coupon,.k-coupon *,.k-chip,.k-chip *){background:none!important}.k-scene,.k-stage,.k-sends{visibility:hidden}" });
    await cut(page, `${shots}/give.png`, [page.locator(".k-why"), page.locator(".k-coupon")], [0, 6, 0, 0]);
    await bare.evaluate((el) => (el as Element).remove());
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(3_000);
    await shot("success");
    await page.context().close();

    // the staff's list of customers, Ana first
    const tables = demoTables(), leads = demoLeads(118), swap = ["nome", "cognome", "email"] as const;
    const [a, b] = [leads[0], leads[1]];
    for (const k of swap) [a[k], b[k]] = [b[k], a[k]];
    Object.assign(a, { nome: ANA.first, cognome: ANA.last, email: ANA.email, matched_product_id: "brevia-gopress", product_name: "Brevia GoPress", discount_code: CODE, match_percent: 98, store_id: "store-a" });
    tables.quiz_sessions = leads;
    tables.quiz_funnel_events = demoVisits(leads);
    const staff = await open(browser, 520, 1000, 3), backend = new MockBackend(tables);
    await signInAs(staff, backend, "manager");
    await boot(staff, { backend, storeId: "store-a", lang });
    await staff.goto("/manager", { waitUntil: "domcontentloaded" });
    await openPlace(staff, "Customers");
    const rows = staff.locator("main .s-day .s-row");
    await expect(rows.nth(6)).toBeVisible({ timeout: 20_000 });
    await staff.waitForTimeout(800);
    await staff.addStyleTag({ content: "nav,.s-tools,header{visibility:hidden}main .s-day .s-row{background:#fff}" });
    await cut(staff, `${shots}/row.png`, [rows.nth(0)]);
    await cut(staff, `${shots}/rows.png`, [rows.nth(0), rows.nth(5)]);
    await staff.context().close();

    // the e-mail as it is sent
    const product = demoTables(lang).custom_products.find((p) => p.id === "brevia-gopress")!, [title, subtitle, shop] = MAIL[lang];
    const html = buildEmail({ lang, nome: ANA.first, cognome: ANA.last, email: ANA.email, pct: 98, code: CODE, faq: [], siteUrl: BASE, tpl: fillTemplate({ header_title: title, header_subtitle: subtitle, footer_store_name: shop, sender_name: shop } as never, lang, ANA.first, 98), productName: "Brevia GoPress", productPrice: "", productImage: String(product.image_url), productVideo: "" });
    const mail = await open(browser, 390, 1180, 3);
    await mail.route("**/mail.html", (r) => r.fulfill({ contentType: "text/html", body: html }));
    await mail.goto("/mail.html");
    await expect.poll(() => mail.evaluate(() => [...document.images].every((i) => i.naturalWidth > 0))).toBe(true);
    await mail.screenshot({ path: `${shots}/mail.png` });
    await mail.setViewportSize({ width: 390, height: 1800 });
    await mail.evaluate((code) => { // the blue box around the code
      let el = [...document.querySelectorAll<HTMLElement>("*")].filter((e) => e.children.length === 0 && e.textContent?.includes(code)).pop()!;
      while (el.parentElement && !(getComputedStyle(el).backgroundImage.includes("gradient") && el.offsetHeight > 120)) el = el.parentElement;
      el.id = "code-box";
      el.scrollIntoView({ block: "center" });
    }, CODE);
    await cut(mail, `${shots}/code.png`, [mail.locator("#code-box")]);
    await mail.context().close();
  }

  fs.mkdirSync(`${OUT}/${lang}`, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1920 }, deviceScaleFactor: 1 });
  for (const piece of (lang === "en" ? [...PIECES, ...README_PIECES] : PIECES).filter((p) => !WANTED || WANTED.includes(p))) {
    await page.goto(`file://${KIT}?piece=${piece}&lang=${lang}&screens=file://${SCREENS}`);
    await expect(page.locator(".piece")).toBeVisible();
    await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
    // no word may leave the picture (the two halves of the carousel that is one picture excepted)
    if (!piece.startsWith("swipe")) expect.soft(await page.evaluate(() => { const r = document.querySelector(".piece")!.getBoundingClientRect(); return [...document.querySelectorAll("h1,p,.say,.fine,.logo")].filter((e) => { const b = e.getBoundingClientRect(); return b.left < r.left || b.right > r.right || b.bottom > r.bottom || b.top < r.top; }).map((e) => e.textContent); }), `${lang} ${piece}`).toEqual([]);
    const path = piece === "social" ? here("../docs/socialpreview.png") : piece.startsWith("look-") ? here(`../docs/media/${piece}.jpg`) : `${OUT}/${lang}/${piece}.jpg`;
    await page.locator(".piece").screenshot(path.endsWith(".png") ? { path } : { path, type: "jpeg", quality: 90 });
  }
  await page.context().close();
});
