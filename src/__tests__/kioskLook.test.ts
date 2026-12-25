import { beforeEach, describe, expect, it } from "vitest";
import { usesNewLook } from "@/lib/kioskLook";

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
});
