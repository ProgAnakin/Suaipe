import { beforeEach, describe, expect, it } from "vitest";
import { adoptLookFromUrl, usesNewLook } from "@/lib/kioskLook";

describe("usesNewLook", () => {
  beforeEach(() => localStorage.clear());

  it("is off when nothing is configured", () => {
    for (const unset of [undefined, "", " , "]) expect(usesNewLook("milano", unset)).toBe(false);
  });

  it("is on for the listed stores only", () => {
    expect(usesNewLook("milano", "milano, lisboa")).toBe(true);
    expect(usesNewLook("lisboa", "milano, lisboa")).toBe(true);
    expect(usesNewLook("dublino", "milano, lisboa")).toBe(false);
    expect(usesNewLook("dublino", "all")).toBe(true);
    expect(usesNewLook(null, "milano")).toBe(false);
  });

  it("lets one device decide for itself, both ways", () => {
    localStorage.setItem("wb_ui", "1");
    expect(usesNewLook("milano", "all")).toBe(false);
    localStorage.setItem("wb_ui", "2");
    expect(usesNewLook("milano", undefined)).toBe(true);
  });

  it("takes the device's choice from the address, once, and leaves the rest of the address alone", () => {
    const open = (path: string) => { window.history.replaceState(null, "", path); adoptLookFromUrl(); return window.location.pathname + window.location.search; };
    expect(open("/?ui=2&x=1")).toBe("/?x=1");
    expect(usesNewLook("milano", undefined)).toBe(true);
    open("/?ui=1");
    expect(usesNewLook("milano", "all")).toBe(false);
    open("/?ui=nonsense");
    expect(localStorage.getItem("wb_ui")).toBe("1");
    open("/?ui=0");
    expect(localStorage.getItem("wb_ui")).toBeNull();
    expect(open("/?x=1")).toBe("/?x=1");
  });
});
