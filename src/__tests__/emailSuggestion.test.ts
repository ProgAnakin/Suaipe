import { describe, expect, it } from "vitest";
import { domainCompletions, suggestEmail } from "@/lib/emailSuggestion";

describe("suggestEmail", () => {
  it.each([
    ["marco@gmial.com", "marco@gmail.com"],
    ["marco@gmai.com", "marco@gmail.com"],
    ["marco@gmail.con", "marco@gmail.com"],
    ["marco@gmail.it", "marco@gmail.com"],
    ["marco@gmail", "marco@gmail.com"],
    ["Marco@Gnail.com ", "marco@gmail.com"],
    ["a.b+c@hotmial.com", "a.b+c@hotmail.com"],
    ["ana@hotmail.con", "ana@hotmail.com"],
    ["ana@icloud", "ana@icloud.com"],
    ["ana@iclud.com", "ana@icloud.com"],
    ["ana@outlok.com", "ana@outlook.com"],
    ["ana@yaho.com", "ana@yahoo.com"],
    ["lu@libreo.it", "lu@libero.it"],
    ["jean@ornage.fr", "jean@orange.fr"],
    ["info@miaazienda.con", "info@miaazienda.com"],
  ])("%s → %s", (typed, meant) => expect(suggestEmail(typed)).toBe(meant));

  // a wrong suggestion is a customer talked out of their own address
  it.each([
    "marco@gmail.com", "marco@hotmail.it", "marco@hotmail.fr", "x@mail.com", "x@email.it", "x@ymail.com", "x@me.com", "x@tin.it",
    "x@tim.it", "x@free.fr", "x@polimi.it", "x@unibo.it", "x@tcd.ie", "x@usp.br", "x@example.com", "x@azienda.it", "x@amazon.com", "x@google.com",
    "x@hotel.com", "x@studio-rossi.it", "", "marco", "marco@", "@gmail.com",
  ])("%s is left alone", (typed) => expect(suggestEmail(typed)).toBeNull());
});

describe("domainCompletions", () => {
  it("offers the usual endings of the customer's language once there is a name", () => {
    expect(domainCompletions("m", "it")).toEqual([]);
    expect(domainCompletions("marco", "it")).toContain("libero.it");
    expect(domainCompletions("marco@", "fr")).toContain("orange.fr");
  });
  it("narrows down with what is typed, and goes away when the address is complete or already elsewhere", () => {
    expect(domainCompletions("marco@h", "it")).toEqual(["hotmail.it"]);
    expect(domainCompletions("marco@gmail.com", "it")).toEqual([]);
    expect(domainCompletions("marco@azienda", "it")).toEqual([]);
  });
});
