import { defineConfig } from "@playwright/test";

// The kiosk in Safari on Apple's iPad Simulator (.github/workflows/ipad-simulator.yml). Playwright is only the test runner here:
// the browser is the simulator's own, driven through safaridriver (e2e/ipad/device.ts). One device, so one test at a time.
export default defineConfig({
  testDir: "./e2e/ipad",
  workers: 1,
  retries: 0,
  timeout: 300_000,
  reporter: "list",
  outputDir: "ipad-results/.runner",
});
