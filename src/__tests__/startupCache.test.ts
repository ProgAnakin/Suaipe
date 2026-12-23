import { describe, it, expect, beforeEach } from "vitest";
import { checkCacheIntegrity, readCache, writeCache, clearCache } from "@/lib/startupCache";

// Use a fresh localStorage-like store per test
beforeEach(() => {
  localStorage.clear();
});

describe("writeCache / readCache", () => {
  it("stores and retrieves a value", () => {
    writeCache("test", { x: 1 });
    expect(readCache("test")).toEqual({ x: 1 });
  });

  it("returns null after TTL expires", () => {
    writeCache("old", "data");
    // Manually corrupt the timestamp to simulate expiry
    const raw = localStorage.getItem("wm_cache_old")!;
    const entry = JSON.parse(raw);
    entry.ts = Date.now() - 8 * 24 * 60 * 60 * 1000; // 8 days ago > 7 days
    localStorage.setItem("wm_cache_old", JSON.stringify(entry));
    expect(readCache("old")).toBeNull();
  });

  it("survives a night: an iPad restarted without wifi keeps the shop's real catalogue", () => {
    writeCache("catalogue", { products: 12 });
    const entry = JSON.parse(localStorage.getItem("wm_cache_catalogue")!);
    entry.ts = Date.now() - 3 * 24 * 60 * 60 * 1000;
    localStorage.setItem("wm_cache_catalogue", JSON.stringify(entry));
    expect(readCache("catalogue")).toEqual({ products: 12 });
  });

  it("returns null for unknown key", () => {
    expect(readCache("missing")).toBeNull();
  });

  it("clearCache removes the entry", () => {
    writeCache("bye", 42);
    clearCache("bye");
    expect(readCache("bye")).toBeNull();
  });
});

describe("checkCacheIntegrity", () => {
  it("purges all wm_cache_* entries when version is stale", () => {
    // Seed old-version cache entries
    localStorage.setItem("wm_cache_foo", JSON.stringify({ data: "stale", ts: Date.now() }));
    localStorage.setItem("wm_cache_bar", JSON.stringify({ data: "stale2", ts: Date.now() }));
    localStorage.setItem("wm_cache_version", "0"); // old version

    checkCacheIntegrity();

    // Entries should be purged
    expect(localStorage.getItem("wm_cache_foo")).toBeNull();
    expect(localStorage.getItem("wm_cache_bar")).toBeNull();
    // Version should be updated
    expect(localStorage.getItem("wm_cache_version")).toBe("2");
  });

  it("keeps cache entries when version matches", () => {
    localStorage.setItem("wm_cache_version", "2");
    localStorage.setItem("wm_cache_keep", JSON.stringify({ data: "ok", ts: Date.now() }));

    checkCacheIntegrity();

    expect(localStorage.getItem("wm_cache_keep")).not.toBeNull();
  });
});
