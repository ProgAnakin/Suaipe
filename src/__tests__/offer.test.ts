import { describe, expect, it } from "vitest";
import { translations, type Lang } from "@/i18n/translations";
import { emailItems, isRealLink, matchReasons, offeredDiscount } from "@/lib/offer";

describe("offeredDiscount — the percent the e-mail function will use", () => {
  it("keeps 0: a store may give no discount", () => expect(offeredDiscount(0)).toBe(0));
  it.each([null, undefined, Number.NaN])("falls back to 5 when unset (%s)", (v) => expect(offeredDiscount(v)).toBe(5));
  it("clamps like the e-mail function", () => expect([offeredDiscount(8), offeredDiscount(150), offeredDiscount(-3)]).toEqual([8, 99, 0]));
});

describe("emailItems — only what the e-mail carries", () => {
  it("does not count the bundled '#' as a video", () => {
    expect(emailItems({ discount: 10, video: "#", hasFaq: true })).toEqual(["code", "faq"]);
    expect([isRealLink("#"), isRealLink("http://x.example/v"), isRealLink("https://x.example/v")]).toEqual([false, false, true]); // the e-mail drops http too
  });
  it("names a video when there is one", () => expect(emailItems({ discount: 5, video: "https://youtu.be/x", hasFaq: false })).toEqual(["code", "video"]));
  it("promises no code without a discount", () => expect(emailItems({ discount: 0, video: null, hasFaq: false })).toEqual(["product"]));
});

describe("matchReasons", () => {
  const tags = { 1: "sport", 2: "audio", 3: "travel" };
  it("keeps the product's own topics the visitor said yes to", () =>
    expect(matchReasons(["travel", "tech", "sport"], { 1: true, 2: true, 3: false }, tags)).toEqual(["sport"]));
  it("is empty when nothing is in common", () => expect(matchReasons(["style"], { 1: true, 2: false, 3: false }, tags)).toEqual([]));
});

// The kiosk once promised a manual nobody sends, an "exclusive" pack, a "VIP" discount, a "perfect match" at 45 % and an
// unsubscribe link that does not exist. None of it may come back, in any language.
describe("customer texts promise only what the app does", () => {
  const FORBIDDEN = /manual|manuel|esclusiv|exclusiv|\bvip\b|perf[ei]t|perfect|parfait|gdpr|rgpd|spam-free|unsubscribe|cancellarti|cancelar a|darte de baja|désinscription|match|\p{Extended_Pictographic}/iu;
  it.each(Object.keys(translations) as Lang[])("%s", (lang) => {
    const { splash, welcome, quiz, result, success, inactivity } = translations[lang];
    const said: string[] = [];
    const walk = (node: unknown) => {
      if (typeof node === "string") said.push(node);
      else if (typeof node === "function") said.push(String((node as (...a: unknown[]) => unknown)("Anna", 8)));
      else if (node && typeof node === "object") Object.values(node).forEach(walk);
    };
    walk({ splash, welcome, quiz, result, success, inactivity });
    expect(said.length).toBeGreaterThan(40);
    expect(said.filter((s) => FORBIDDEN.test(s))).toEqual([]);
  });
});
