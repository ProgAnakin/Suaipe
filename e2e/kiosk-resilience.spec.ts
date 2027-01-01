import { test, expect, type Page } from "@playwright/test";
import { AVAILABLE_TAGS } from "../src/data/products";
import { questions } from "../src/data/questions";
import { NETWORK_TIMEOUT_MS, RESULT_INACTIVITY_TIMEOUT_MS } from "../src/config/timings";
import { MockBackend, seedTables } from "./support/mock-backend";
import { STORE_ID, VISITOR, appErrors, boot, claimButton, installTimeSkew, skewTime, type Booted, consentBox, emailInput, fillWelcome, firstNameInput, noButton, playToResult, restartButton, screenText, startButton, startGame, tapToStart, yesButton, attractCta, BROKEN_TEXT, answerAll, labelRe, T } from "./support/kiosk";

// The REAL kiosk, driven end to end against an in-memory backend that can be told to misbehave.
// Every test documents one way the real world fails — flaky wifi, a half-down backend, a double
// tap, a corrupted device — and what a customer standing in front of the iPad must (not) see.

test.use({ serviceWorkers: "block" });
test.describe.configure({ timeout: T(60_000) });

/** A catalogue with ONE product that is not in the bundled fallback and wins every quiz. */
const DB_ONLY = {
  id: "only-in-db", name: "Only In DB", description: "Lives in the database, not in the bundle", price: "€10,00",
  rating: 4, image_url: "/products/placeholder.png", video_url: null, tags: [...AVAILABLE_TAGS], faq: [], status: "active",
};
const backendWithDbOnlyProduct = () => {
  const tables = seedTables();
  tables.custom_products = [DB_ONLY];
  return new MockBackend(tables);
};

/**
 * The kiosk's "nobody is here" window is 90 s and its countdown ticks once a second — too slow to wait for in a
 * test, and Playwright's fake clock also freezes framer-motion's exit animations (the overlay would stay on screen
 * at "1 s" forever). So the two timers of that feature are shortened instead, and only once the test says so (the
 * form must be typed at normal speed): a 90 s `setTimeout` becomes 1.5 s, a 1 s `setInterval` 100 ms.
 */
async function speedUpInactivity(page: Page) {
  await page.addInitScript(({ windowMs, tickMs }) => {
    const w = window as unknown as { __fastInactivity?: boolean };
    const st = window.setTimeout.bind(window);
    const si = window.setInterval.bind(window);
    window.setTimeout = ((fn: TimerHandler, ms?: number, ...a: unknown[]) =>
      st(fn, w.__fastInactivity && ms === windowMs ? 1_500 : ms, ...a)) as typeof window.setTimeout;
    window.setInterval = ((fn: TimerHandler, ms?: number, ...a: unknown[]) =>
      si(fn, w.__fastInactivity && ms === tickMs ? 100 : ms, ...a)) as typeof window.setInterval;
  }, { windowMs: RESULT_INACTIVITY_TIMEOUT_MS, tickMs: 1_000 });
}

/** Switch the shortened timers on and re-arm the walk-away window (a touch restarts it — now at the short length). */
const startInactivityNow = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { __fastInactivity?: boolean }).__fastInactivity = true;
    window.dispatchEvent(new MouseEvent("mousedown"));
  });

test.describe("journey", () => {
  test("a full visit stores exactly one well-formed lead and leaves nothing of the visitor behind", async ({ page }) => {
    const { backend, errors, t } = await boot(page);
    await playToResult(page, t);
    await expect(page.getByText(VISITOR.email)).toBeVisible();
    expect(BROKEN_TEXT.test(await screenText(page))).toBe(false);

    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });

    const rows = backend.rows("quiz_sessions");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      email: VISITOR.email, nome: VISITOR.first, cognome: VISITOR.last, store_id: STORE_ID,
      language: "en", email_sent: false,
    });
    expect(Object.keys(rows[0].answers)).toHaveLength(8);
    expect(rows[0].consent_given_at).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(rows[0].product_image).toMatch(/^https:\/\//);
    expect(rows[0].match_percent).toBeGreaterThanOrEqual(45);
    expect(rows[0].match_percent).toBeLessThanOrEqual(98);

    const events = backend.rows("quiz_funnel_events");
    expect(events.map((e) => e.event_type)).toEqual(["quiz_started", "result_shown", "claimed"]);
    expect(new Set(events.map((e) => e.funnel_key)).size).toBe(1);

    // the next customer starts clean: no name / e-mail left in either storage
    await restartButton(page, t).click();
    await expect(attractCta(page, t)).toBeVisible();
    const leftovers = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(leftovers).not.toMatch(/marco|rossi|example\.com/i);

    expect(appErrors(errors)).toEqual([]);
  });

  test("an abandoned welcome form is cleared: the next customer does not read the previous one's name and address", async ({ page }) => {
    await speedUpInactivity(page);
    const { t } = await boot(page);
    await tapToStart(page, t);
    await fillWelcome(page, t); // name, address and consent typed — then nobody touches the iPad
    await startInactivityNow(page);
    await expect(page.getByRole("dialog", { name: t.inactivity.title })).toBeVisible({ timeout: T(10_000) });
    await expect(attractCta(page, t)).toBeVisible({ timeout: T(20_000) }); // the countdown ran out: back to the attract loop
    await tapToStart(page, t);
    await expect(firstNameInput(page, t)).toHaveValue("");
    await expect(emailInput(page, t)).toHaveValue("");
    await expect(consentBox(page)).not.toBeChecked();
  });

  test("a slow finger on \"Start over\" starts over: the previous person's name does not stay", async ({ page }) => {
    await speedUpInactivity(page);
    const { t } = await boot(page);
    await tapToStart(page, t);
    await fillWelcome(page, t);
    await startInactivityNow(page);
    const again = page.getByRole("dialog", { name: t.inactivity.title }).getByRole("button", { name: t.inactivity.restart });
    await page.evaluate(() => { (window as unknown as { __fastInactivity?: boolean }).__fastInactivity = false; }); // an ordinary countdown would hide the fault
    await again.hover();
    await page.mouse.down(); await page.waitForTimeout(600); await page.mouse.up();
    await expect(attractCta(page, t)).toBeVisible({ timeout: T(5_000) });
  });

  test("a second visitor after a restart gets a new funnel key", async ({ page }) => {
    const { backend, t } = await boot(page);
    for (const email of ["one@example.com", "two@example.com"]) {
      await playToResult(page, t, undefined, { first: "Ana", last: "Souza", email });
      await claimButton(page, t).click();
      await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
      await restartButton(page, t).click();
      await expect(attractCta(page, t)).toBeVisible();
    }
    expect(backend.rows("quiz_sessions").map((r) => r.email)).toEqual(["one@example.com", "two@example.com"]);
    expect(new Set(backend.rows("quiz_funnel_events").map((e) => e.funnel_key)).size).toBe(2);
  });
});

test.describe("catalogue loading", () => {
  test("the kiosk recommends from the database catalogue, not from the bundled fallback", async ({ page }) => {
    const { backend, t } = await boot(page, { backend: backendWithDbOnlyProduct() });
    await playToResult(page, t);
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
    expect(backend.rows("quiz_sessions")[0].matched_product_id).toBe("only-in-db");
  });

  test("a failing catalogue request does not wipe a good cached catalogue", async ({ page }) => {
    const backend = backendWithDbOnlyProduct();
    const { t } = await boot(page, { backend });
    await expect.poll(() => backend.calls("/rest/v1/quiz_cards").length).toBeGreaterThan(0);
    await expect(attractCta(page, t)).toBeVisible();
    // the next load: the products endpoint is down, everything else answers
    backend.fail("/rest/v1/custom_products", { kind: "status", status: 500 });
    await page.reload({ waitUntil: "domcontentloaded" });
    await playToResult(page, t);
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
    expect(backend.rows("quiz_sessions").at(-1)?.matched_product_id).toBe("only-in-db");
  });

  // A manager renames a product and changes its price while the iPad stays on (never reloaded).
  const RENAMED = { ...DB_ONLY, name: "Renamed By Manager", price: "€99,00" };
  const expectRenamedProductOnResult = async (page: Page, t: Booted["t"]) => {
    await playToResult(page, t);
    await expect(page.getByText("Renamed By Manager")).toBeVisible();
    await expect(page.getByText("€99,00")).toBeVisible();
  };

  test("an iPad that wakes up picks up the manager's edits without a reload", async ({ page }) => {
    const backend = backendWithDbOnlyProduct();
    await installTimeSkew(page);
    const { t } = await boot(page, { backend });
    await expect(attractCta(page, t)).toBeVisible();
    await expect.poll(() => backend.calls("/rest/v1/custom_products").length).toBe(1);
    backend.rows("custom_products")[0] = RENAMED;
    await skewTime(page, 11 * 60_000);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect.poll(() => backend.calls("/rest/v1/custom_products").length, { timeout: T(10_000) }).toBe(2);
    await expectRenamedProductOnResult(page, t);
  });

  test("the next customer after a restart sees the manager's edits", async ({ page }) => {
    const backend = backendWithDbOnlyProduct();
    await installTimeSkew(page);
    const { t } = await boot(page, { backend });
    await playToResult(page, t);
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
    backend.rows("custom_products")[0] = RENAMED;
    await skewTime(page, 2 * 60_000);
    await restartButton(page, t).click();
    await expect(attractCta(page, t)).toBeVisible();
    await expect.poll(() => backend.calls("/rest/v1/custom_products").length, { timeout: T(10_000) }).toBe(2);
    await expectRenamedProductOnResult(page, t);
  });

  test("data that arrives in the middle of a visit waits for the next customer", async ({ page }) => {
    const backend = backendWithDbOnlyProduct();
    await installTimeSkew(page);
    // The refresh must arrive mid-QUIZ. On a slow machine the form alone takes longer than any fixed delay, so the
    // answer is held until the quiz is on screen — and the kiosk's 12 s network timeout is stretched to allow it.
    await page.addInitScript((timeoutMs) => {
      const st = window.setTimeout.bind(window);
      window.setTimeout = ((fn: TimerHandler, ms?: number, ...a: unknown[]) => st(fn, ms === timeoutMs ? 300_000 : ms, ...a)) as typeof window.setTimeout;
    }, NETWORK_TIMEOUT_MS);
    const { t } = await boot(page, { backend });
    await expect(attractCta(page, t)).toBeVisible();
    await expect.poll(() => backend.calls("/rest/v1/quiz_cards").length).toBe(1);
    // the manager rewrites the first question and renames the product…
    backend.rows("quiz_cards")[0].text_en = "A brand new first question?";
    backend.rows("custom_products")[0] = RENAMED;
    // …and the refresh that picks it up answers slowly
    let answer = () => {};
    backend.fail("/rest/v1/quiz_cards", { kind: "hold", until: new Promise<void>((r) => { answer = r; }) }, { times: 1 });
    await skewTime(page, 11 * 60_000);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    // a customer starts while that refresh is still in flight
    await tapToStart(page, t);
    await fillWelcome(page, t);
    await startGame(page, t);
    await expect(page.getByText(questions[0].text)).toBeVisible();
    await expect.poll(() => backend.calls("/rest/v1/quiz_cards").length, { timeout: T(10_000) }).toBe(2);
    answer(); // the refreshed data arrives now — mid-quiz
    await expect.poll(() => page.evaluate(() => localStorage.getItem("wm_cache_startup_milano") ?? ""), { timeout: T(10_000) }).toContain("A brand new first question?");
    await expect(page.getByText(questions[0].text)).toBeVisible(); // the card under the customer did not change
    await expect(page.getByText("A brand new first question?")).toHaveCount(0);
    await answerAll(page, t);
    await expect(claimButton(page, t)).toBeVisible({ timeout: T(20_000) });
    await expect(page.getByText("Only In DB")).toBeVisible(); // this visit was matched against the data it started with
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
    // …and the next customer gets the new questions and the new catalogue
    await restartButton(page, t).click();
    await tapToStart(page, t);
    await fillWelcome(page, t, { first: "Ana", last: "Souza", email: "ana.souza@example.com" });
    await startGame(page, t);
    await expect(page.getByText("A brand new first question?")).toBeVisible();
    await answerAll(page, t);
    await expect(page.getByText("Renamed By Manager")).toBeVisible({ timeout: T(20_000) });
  });

  test("an idle kiosk re-reads its data on a timer (the cache is rewritten)", async ({ page }) => {
    const backend = backendWithDbOnlyProduct();
    await page.clock.install(); // controls the 5-minute idle timer; only the data layer is asserted afterwards
    const { t } = await boot(page, { backend });
    await expect(attractCta(page, t)).toBeVisible();
    await expect.poll(() => backend.calls("/rest/v1/custom_products").length).toBe(1);
    backend.rows("custom_products")[0] = RENAMED;
    await page.clock.fastForward(6 * 60_000);
    await expect.poll(() => backend.calls("/rest/v1/custom_products").length, { timeout: T(10_000) }).toBeGreaterThan(1);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("wm_cache_startup_milano") ?? ""), { timeout: T(10_000) })
      .toContain("Renamed By Manager");
  });

  test("when every startup request hangs the welcome form still appears and the quiz still runs", async ({ page }) => {
    const backend = new MockBackend();
    for (const table of ["product_settings", "custom_products", "product_global_status", "quiz_cards"]) {
      backend.fail(`/rest/v1/${table}`, { kind: "hang" });
    }
    const { t, errors } = await boot(page, { backend });
    await tapToStart(page, t);
    await fillWelcome(page, t);
    await startButton(page, t).click();
    // either the quiz starts straight away or after the loading screen's 10 s fallback
    await expect(yesButton(page, t)).toBeVisible({ timeout: T(25_000) });
    // every startup request hangs ON PURPOSE, so the kiosk logs — once its own 12 s timeout fires, which a
    // slow runner reaches before this line and a laptop does not — that the refresh failed: that log is the
    // behaviour under test, not an error
    expect(appErrors(errors).filter((e) => !/startup data refresh failed: TimeoutError/.test(e))).toEqual([]);
  });
});

test.describe("claiming the match", () => {
  test("two transient server errors are retried transparently — one lead, one success screen", async ({ page }) => {
    const backend = new MockBackend();
    backend.fail("/rest/v1/quiz_sessions", { kind: "status", status: 503 }, { method: "POST", times: 2 });
    const { t } = await boot(page, { backend });
    await playToResult(page, t);
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
    expect(backend.rows("quiz_sessions")).toHaveLength(1);
  });

  test("when the backend is down the lead waits on the iPad, the customer is told so, and it is delivered by itself", async ({ page }) => {
    const backend = new MockBackend();
    backend.fail("/rest/v1/quiz_sessions", { kind: "status", status: 503 }, { method: "POST" });
    backend.fail("/rest/v1/quiz_funnel_events", { kind: "status", status: 503 }, { method: "POST" });
    const { t } = await boot(page, { backend });
    await playToResult(page, t);
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
    await expect(page.getByText(t.success.queuedNote)).toBeVisible(); // not "your e-mail is on its way"
    await expect(page.getByText(t.success.productOnWay)).toHaveCount(0);
    expect(backend.rows("quiz_sessions")).toHaveLength(0);

    // the backend recovers; the iPad has been restarted meanwhile
    backend.clearFaults();
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect.poll(() => backend.rows("quiz_sessions").length, { timeout: T(15_000) }).toBe(1);
    expect(backend.rows("quiz_sessions")[0]).toMatchObject({ email: VISITOR.email, nome: VISITOR.first, store_id: STORE_ID, email_sent: false });
    // the visit it came from counts as a claim, not as a customer who walked away — none of its steps had got through
    await expect.poll(() => backend.rows("quiz_funnel_events").map((e) => e.event_type), { timeout: T(10_000) }).toEqual(["quiz_started", "result_shown", "claimed"]);
    expect(new Set(backend.rows("quiz_funnel_events").map((e) => `${e.funnel_key}|${e.store_id}`)).size).toBe(1);
    // and nothing of the visitor stays on the device
    await expect.poll(() => page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toMatch(/marco|rossi/i);
  });

  test("a lead the database refuses is not queued: the customer sees the error and can try again", async ({ page }) => {
    const backend = new MockBackend();
    backend.fail("/rest/v1/quiz_sessions", { kind: "status", status: 403, body: { code: "42501", message: "new row violates row-level security policy" } }, { method: "POST" });
    const { t } = await boot(page, { backend });
    await playToResult(page, t);
    await claimButton(page, t).click();
    await expect(page.getByText(t.changeEmail.connectionError)).toBeVisible({ timeout: T(15_000) });
    await expect(restartButton(page, t)).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("wb_claim_outbox"))).toBeNull();
    backend.clearFaults();
    await expect(claimButton(page, t)).toBeEnabled({ timeout: T(10_000) });
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
    expect(backend.rows("quiz_sessions")).toHaveLength(1);
  });

  test("an iPad restarted without a backend keeps the shop's own catalogue, however old the last read is", async ({ page }) => {
    const backend = backendWithDbOnlyProduct();
    await installTimeSkew(page);
    const { t } = await boot(page, { backend });
    await expect.poll(() => page.evaluate(() => localStorage.getItem("wm_cache_startup_milano") ?? ""), { timeout: T(10_000) }).toContain("Only In DB");
    backend.fail("/rest/v1/", { kind: "abort" });
    await page.evaluate(() => { // the last good read was two days ago
      const e = JSON.parse(localStorage.getItem("wm_cache_startup_milano")!);
      localStorage.setItem("wm_cache_startup_milano", JSON.stringify({ ...e, ts: e.ts - 2 * 86_400_000 }));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await playToResult(page, t);
    await expect(page.getByText("Only In DB")).toBeVisible();
  });

  test("a lost response (saved on the server, never acknowledged) does not create a duplicate lead", async ({ page }) => {
    const backend = new MockBackend();
    backend.fail("/rest/v1/quiz_sessions", { kind: "lost-response" }, { method: "POST", times: 1 });
    const { t } = await boot(page, { backend });
    await playToResult(page, t);
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
    expect(backend.rows("quiz_sessions")).toHaveLength(1);
  });

  test("a request that never answers does not freeze the result screen forever", async ({ page }) => {
    const backend = new MockBackend();
    backend.fail("/rest/v1/quiz_sessions", { kind: "hang" }, { method: "POST", times: 1 });
    const { t } = await boot(page, { backend });
    await playToResult(page, t);
    await claimButton(page, t).click();
    // one timeout, not three: the lead is kept on the iPad and delivered in the background
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(25_000) });
    await expect.poll(() => backend.rows("quiz_sessions").length, { timeout: T(15_000) }).toBe(1);
  });

  test("double-tapping the claim button sends one lead", async ({ page }) => {
    const backend = new MockBackend();
    backend.fail("/rest/v1/quiz_sessions", { kind: "delay", ms: 600 }, { method: "POST" });
    const { t } = await boot(page, { backend });
    await playToResult(page, t);
    await claimButton(page, t).dblclick();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
    expect(backend.rows("quiz_sessions")).toHaveLength(1);
  });

  test("going offline on the result screen does not lose the lead: it is claimed at once and leaves when the network is back", async ({ page, context }) => {
    const { backend, t } = await boot(page);
    await playToResult(page, t);
    await context.setOffline(true);
    await expect(page.getByText(t.welcome.offlineBanner)).toBeVisible();
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(10_000) });
    await expect(page.getByText(t.success.queuedNote)).toBeVisible();
    expect(backend.rows("quiz_sessions")).toHaveLength(0);
    // the customer walks away and the next one starts; the network returns in the middle of their visit
    await restartButton(page, t).click();
    await tapToStart(page, t);
    await context.setOffline(false);
    await expect.poll(() => backend.rows("quiz_sessions").length, { timeout: T(15_000) }).toBe(1);
    expect(backend.rows("quiz_sessions")[0]).toMatchObject({ email: VISITOR.email });
    expect(await page.evaluate(() => localStorage.getItem("wb_claim_outbox"))).toBeNull();
    // that visit is complete, each step once; the claim was not booked on the visitor who is there now
    await expect.poll(() => backend.rows("quiz_funnel_events").map((e) => e.event_type), { timeout: T(10_000) }).toEqual(["quiz_started", "result_shown", "claimed"]);
    expect(new Set(backend.rows("quiz_funnel_events").map((e) => e.funnel_key)).size).toBe(1);
  });
});

test.describe("welcome form", () => {
  test("taps that were meant for the screen before never tick the consent", async ({ page }) => {
    const { t } = await boot(page);
    await tapToStart(page, t);
    await expect(consentBox(page)).toBeVisible();
    await page.waitForTimeout(1_500); // where the box comes to stand
    const box = (await consentBox(page).boundingBox())!, [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.reload();
    await attractCta(page, t).click();
    for (let i = 0; i < 16; i++) { await page.mouse.click(x, y); await page.waitForTimeout(70); }
    await expect(consentBox(page)).not.toBeChecked();
    await page.waitForTimeout(1_600);
    await page.mouse.click(x, y); // somebody who reads it first and then ticks it, before writing a word
    await expect(consentBox(page)).toBeChecked();
  });

  test("a hanging e-mail cooldown check does not trap the customer on the form", async ({ page }) => {
    const backend = new MockBackend();
    backend.fail("/rest/v1/rpc/check_email_cooldown", { kind: "hang" });
    const { t } = await boot(page, { backend });
    await tapToStart(page, t);
    await fillWelcome(page, t);
    await startButton(page, t).click();
    await expect(yesButton(page, t)).toBeVisible({ timeout: T(25_000) });
  });

  for (const fault of [{ kind: "status", status: 500 }, { kind: "abort" }, { kind: "malformed" }] as const) {
    test(`a failing cooldown check (${fault.kind}) lets the visitor in (the server rate-limits e-mails anyway)`, async ({ page }) => {
      const backend = new MockBackend();
      backend.fail("/rest/v1/rpc/check_email_cooldown", fault);
      const { t } = await boot(page, { backend });
      await tapToStart(page, t);
      await fillWelcome(page, t);
      await startGame(page, t);
    });
  }

  test("an address corrected, or a consent withdrawn, while the first one is being checked does not start with the old one", async ({ page }) => {
    const { t, backend } = await boot(page);
    backend.fail("/rest/v1/rpc/check_email_cooldown", { kind: "delay", ms: 1_500 });
    await tapToStart(page, t);
    await fillWelcome(page, t, { ...VISITOR, email: "marco.rosi@example.com" });
    await startButton(page, t).click();
    await emailInput(page, t).fill(VISITOR.email);
    await page.waitForTimeout(2_500);
    await expect(emailInput(page, t)).toHaveValue(VISITOR.email); // still on the form
    await startGame(page, t);
    await answerAll(page, t);
    await claimButton(page, t).click();
    await expect.poll(() => backend.rows("quiz_sessions").map((r) => r.email)).toEqual([VISITOR.email]);
  });

  test("a START dropped because the form changed does not lock the visitor out when the check gets no answer", async ({ page }) => {
    const backend = new MockBackend();
    backend.fail("/rest/v1/rpc/check_email_cooldown", { kind: "delay", ms: 1_500 }, { times: 1 }).fail("/rest/v1/rpc/check_email_cooldown", { kind: "abort" });
    await page.addInitScript(() => { // the first answer is lost on its way: the kiosk waited and then heard nothing
      const real = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const answer = await real(input, init);
        if (String(input instanceof Request ? input.url : input).includes("check_email_cooldown")) throw new TypeError("lost");
        return answer;
      };
    });
    const { t } = await boot(page, { backend });
    await tapToStart(page, t);
    await fillWelcome(page, t, { ...VISITOR, first: "Marc" });
    await startButton(page, t).click();
    await firstNameInput(page, t).fill(VISITOR.first);
    await expect(startButton(page, t)).toBeEnabled({ timeout: T(5_000) });
    await page.waitForTimeout(2_000);
    await startGame(page, t);
  });

  test("an address that is in cooldown is told so and stays on the form", async ({ page }) => {
    const backend = new MockBackend();
    backend.rpc.set("check_email_cooldown", () => [{ in_cooldown: true, hours_remaining: 0.4 }]);
    const { t } = await boot(page, { backend });
    await tapToStart(page, t);
    await fillWelcome(page, t);
    await startButton(page, t).click();
    await expect(page.getByText(t.welcome.cooldownError(1))).toBeVisible();
    await expect(yesButton(page, t)).toHaveCount(0);
    expect(backend.rows("quiz_funnel_events")).toHaveLength(0);
  });

  test("consent is required: without the tick the quiz does not start and nothing is recorded", async ({ page }) => {
    const { backend, t } = await boot(page);
    await tapToStart(page, t);
    await fillWelcome(page, t, { ...VISITOR, consent: false });
    await startButton(page, t).click();
    await expect(page.getByText(t.welcome.consentRequired)).toBeVisible();
    await expect(yesButton(page, t)).toHaveCount(0);
    expect(backend.calls("quiz_funnel_events")).toHaveLength(0);
    await consentBox(page).check();
    await startGame(page, t);
  });

  test("a mistyped address is questioned once: accept the correction, or insist", async ({ page }) => {
    const { backend, t } = await boot(page);
    await tapToStart(page, t);
    await fillWelcome(page, t, { ...VISITOR, email: "marco.rossi@gmial.com" });
    // straight from the keyboard to START, as a person does — press, then lift: the button must still be under the finger
    await emailInput(page, t).focus();
    const start = (await startButton(page, t).boundingBox())!;
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(100);
    await page.mouse.up();
    await expect(page.getByText(t.welcome.emailKeep)).toBeVisible();
    await expect(yesButton(page, t)).toHaveCount(0); // the quiz has not started with a dead address
    await page.getByRole("button", { name: /marco\.rossi@gmail\.com/ }).click();
    await expect(emailInput(page, t)).toHaveValue("marco.rossi@gmail.com");

    await emailInput(page, t).fill("marco@gmial.com"); // somebody who really means it
    await startButton(page, t).click();
    await expect(page.getByText(t.welcome.emailKeep)).toBeVisible();
    await startGame(page, t);
    expect(backend.calls("check_email_cooldown").map((c) => (c.body as { p_email: string }).p_email)).toEqual(["marco@gmial.com"]);
  });

  test("the usual endings are one tap away while the address is typed; the form remembers nobody", async ({ page }) => {
    const { t } = await boot(page, { lang: "it" });
    await tapToStart(page, t);
    await emailInput(page, t).click();
    await page.keyboard.type("marco.rossi");
    await page.getByRole("button", { name: "@libero.it" }).click();
    await expect(emailInput(page, t)).toHaveValue("marco.rossi@libero.it");
    await expect(emailInput(page, t)).toBeFocused();
    await expect(page.getByRole("button", { name: "@gmail.com" })).toHaveCount(0);
    for (const field of [firstNameInput(page, t), emailInput(page, t)]) await expect(field).toHaveAttribute("autocomplete", "off");
  });

  test("empty and malformed fields are rejected with a message each", async ({ page }) => {
    const { t } = await boot(page);
    await tapToStart(page, t);
    await startButton(page, t).click();
    await expect(page.getByText(t.welcome.firstNameError)).toBeVisible();
    await expect(page.getByText(t.welcome.lastNameError)).toBeVisible();
    await emailInput(page, t).fill("not-an-email");
    await emailInput(page, t).blur();
    await expect(page.getByText(t.welcome.emailError)).toBeVisible();
  });

  // What a real keyboard produces: iPadOS "smart punctuation" turns ' into ’, names carry accents,
  // hyphens and (in other scripts) combining marks; the stored name must keep them.
  const NAMES: Array<[string, string, string]> = [
    ["O'Connor", "O'Connor", "straight apostrophe"],
    ["D’Angelo", "D'Angelo", "typographic apostrophe from the iPad keyboard"],
    ["Marie-Claire", "Marie-Claire", "hyphen"],
    ["Zoë José", "Zoë José", "accents"],
    ["Nguyễn", "Nguyễn", "stacked diacritics"],
    ["Café", "Café", "decomposed (NFD) accent"],
    ["Ana  Maria", "Ana Maria", "double space collapses"],
  ];
  for (const [typed, stored, why] of NAMES) {
    test(`name ${JSON.stringify(typed)} is kept (${why})`, async ({ page }) => {
      const { backend, t } = await boot(page);
      await tapToStart(page, t);
      await fillWelcome(page, t, { first: typed, last: "Rossi", email: VISITOR.email });
      await startGame(page, t);
      await answerAll(page, t);
      await expect(claimButton(page, t)).toBeVisible({ timeout: T(20_000) });
      await claimButton(page, t).click();
      await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
      expect(backend.rows("quiz_sessions")[0].nome.normalize("NFC")).toBe(stored.normalize("NFC"));
    });
  }

  test("hostile input never reaches the database as markup, and absurd lengths are capped", async ({ page }) => {
    const { backend, t } = await boot(page);
    await tapToStart(page, t);
    await fillWelcome(page, t, { first: "<script>alert(1)</script>Eve", last: "x".repeat(400), email: VISITOR.email });
    await startGame(page, t);
    await answerAll(page, t);
    await claimButton(page, t).click();
    await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
    const row = backend.rows("quiz_sessions")[0];
    expect(row.nome).not.toMatch(/[<>()]/);
    expect(row.cognome.length).toBeLessThanOrEqual(100);
  });

  test("a book pasted into the address does not freeze the form", async ({ page }) => {
    const { t } = await boot(page);
    await tapToStart(page, t);
    await emailInput(page, t).fill("a@".repeat(50_000));
    expect((await emailInput(page, t).inputValue()).length).toBeLessThanOrEqual(255);
  });

  test("an e-mail address longer than any real one is refused with a message", async ({ page }) => {
    const { backend, t } = await boot(page);
    await tapToStart(page, t);
    await fillWelcome(page, t, { first: "Ana", last: "Souza", email: `${"a".repeat(300)}@example.com` });
    await startButton(page, t).click();
    await expect(page.getByText(t.welcome.emailError)).toBeVisible();
    await page.waitForTimeout(1_000); // had it been accepted, the quiz would be up by now
    await expect(yesButton(page, t)).toHaveCount(0);
    expect(backend.calls("rpc/check_email_cooldown")).toHaveLength(0);
    expect(backend.rows("quiz_funnel_events")).toHaveLength(0);
  });
});

test.describe("staff move the iPad to another store", () => {
  const twoStores = () => {
    const tables = seedTables();
    tables.product_settings = tables.custom_products.flatMap((p) => [
      { product_id: p.id, store_id: "milano", active: true, price_override: "€11,00", discount_percent: 5 },
      { product_id: p.id, store_id: "lisboa", active: true, price_override: "€22,00", discount_percent: 10 }]);
    const backend = new MockBackend(tables);
    backend.functions.set("verify-pin", () => ({ body: { valid: true, locked_seconds: 0 } }));
    return backend;
  };
  const moveAndVisit = async (page: Page, t: Booted["t"], backend: MockBackend, wait: number) => {
    await page.getByRole("button", { name: /Milano/ }).last().click();
    for (const d of "1234") await page.getByRole("button", { name: `Digit ${d}`, exact: true }).click();
    await page.getByRole("button", { name: t.admin.pinStep.confirm, exact: true }).click();
    await page.getByRole("button", { name: /Lisboa/ }).last().click();
    await page.getByRole("button", { name: labelRe(t.admin.storeStep.saveAndReturn) }).click();
    await page.waitForTimeout(wait);
    await fillWelcome(page, t); await startGame(page, t); await answerAll(page, t);
    await claimButton(page, t).click();
    await expect.poll(() => backend.rows("quiz_sessions").length, { timeout: T(15_000) }).toBe(1);
    return backend.rows("quiz_sessions")[0];
  };

  test("while the old store's data is still on its way: the next customer sees the new store's price", async ({ page }) => {
    const backend = twoStores();
    backend.fail("product_settings", { kind: "delay", ms: 4_000 }, { times: 1 });
    const { t } = await boot(page, { backend });
    await tapToStart(page, t);
    expect(await moveAndVisit(page, t, backend, 4_500)).toMatchObject({ store_id: "lisboa", product_price: "€22,00", discount_percent: 10 });
  });

  test("and the new store cannot be read: the catalogue's own price, never the old store's", async ({ page }) => {
    const backend = twoStores();
    const { t } = await boot(page, { backend });
    await tapToStart(page, t);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("wm_cache_startup_milano"))).not.toBeNull();
    backend.fail("product_settings", { kind: "status", status: 500 });
    const lead = await moveAndVisit(page, t, backend, 1_000);
    expect(lead.store_id).toBe("lisboa");
    expect(lead.product_price).not.toBe("€11,00");
  });
});

test.describe("device configuration", () => {
  for (const [label, storeId] of [["no store configured", null], ["a stale store id that no longer exists", "store-that-was-deleted"]] as const) {
    test(`${label}: the kiosk says so and refuses to start, instead of letting the customer finish a quiz that cannot be saved`, async ({ page }) => {
      const { backend, t } = await boot(page, { storeId });
      await tapToStart(page, t);
      await expect(page.getByText(t.welcome.noStore)).toBeVisible(); // the badge
      await fillWelcome(page, t);
      await startButton(page, t).click();
      await expect(page.getByText(t.welcome.noStoreHint)).toBeVisible();
      await page.waitForTimeout(1_000);
      await expect(yesButton(page, t)).toHaveCount(0);
      expect(backend.rows("quiz_sessions")).toHaveLength(0);
      expect(backend.calls("rpc/check_email_cooldown")).toHaveLength(0);
    });
  }

  const BAD_CACHES: Array<[string, string]> = [
    ["not JSON at all", "{not json"],
    ["JSON of the wrong shape", JSON.stringify({ ts: Date.now(), data: { customData: "nope" } })],
    ["JSON null", "null"],
    ["an entry without data", JSON.stringify({ ts: Date.now() })],
  ];
  for (const [label, cache] of BAD_CACHES) {
    test(`a corrupt startup cache (${label}) does not crash the kiosk or the quiz`, async ({ page }) => {
      const { backend, errors, t } = await boot(page, {
        storage: { wm_cache_startup_milano: cache, wm_cache_version: "2", wb_lang: "klingon" },
      });
      await expect(page.locator("#root")).not.toBeEmpty();
      await expect(page.getByTestId("error-boundary")).toHaveCount(0);
      await expect(attractCta(page, t)).toBeVisible();
      await playToResult(page, t);
      await claimButton(page, t).click();
      await expect(restartButton(page, t)).toBeVisible({ timeout: T(15_000) });
      expect(backend.rows("quiz_sessions")).toHaveLength(1);
      expect(appErrors(errors)).toEqual([]);
    });
  }
});

test.describe("restarts", () => {
  for (const stage of ["welcome", "quiz", "result"] as const) {
    test(`reloading the page on the ${stage} screen returns to a working attract screen`, async ({ page }) => {
      const { t } = await boot(page);
      if (stage === "welcome") await tapToStart(page, t);
      if (stage === "quiz") { await tapToStart(page, t); await fillWelcome(page, t); await startGame(page, t); await noButton(page, t).click(); }
      if (stage === "result") await playToResult(page, t);
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(attractCta(page, t)).toBeVisible();
      await expect(firstNameInput(page, t)).toHaveCount(0);
    });
  }
});
