// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveConfig } from "vite";

// How a version reaches the iPads. None of this fails loudly: a wrong line here is a blank kiosk, or a staff area that stays broken
// on one iPad after a rollback. The browser suites block the service worker, so these are pinned in the configuration itself.

const read = (file: string) => readFileSync(resolve(__dirname, "../..", file), "utf8");
const buildWith = (url: string, key: string) => {
  vi.stubEnv("VITE_SUPABASE_URL", url); vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", key);
  return resolveConfig({ configFile: resolve(__dirname, "../../vite.config.ts") }, "build", "production", "production");
};

describe("what a release may never do", () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it("publish a blank page: the build stops without the Supabase settings", async () => {
    for (const [url, key] of [["", ""], ["", "k"], ["https://x.supabase.co", ""], ["x.supabase.co", "k"], ['"https://x.supabase.co"', "k"]])
      await expect(buildWith(url, key), `${url}|${key}`).rejects.toThrow(/must be set to build/);
    await expect(buildWith("https://x.supabase.co", "k")).resolves.toBeTruthy();
    await expect(buildWith("http://127.0.0.1:4317", "k")).resolves.toBeTruthy(); // the iPad simulator suite
  });

  it("answer index.html under the name of a script that is gone", () => {
    const { rewrites } = JSON.parse(read("vercel.json")) as { rewrites: Array<{ source: string }> };
    const served = (path: string) => rewrites.some(({ source }) => new RegExp(`^${source}$`).test(path));
    expect(["/", "/stats", "/manager", "/reset-password", "/privacy"].map(served)).toEqual(Array(5).fill(true));
    expect(served("/assets/Stats-gone.js")).toBe(false);
  });

  it("fill the iPad's offline copy from the browser's cache, or with files the kiosk never shows", () => {
    const config = read("vite.config.ts");
    expect(config).toContain("dontCacheBustURLsMatching: /(?!)/");
    expect(config).toMatch(/globIgnores:.*"products\/\*\.png".*"og-image\.png"/);
    expect(read("src/main.tsx")).toContain('addEventListener("vite:preloadError"');
  });
});
