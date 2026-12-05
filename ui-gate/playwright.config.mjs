import { defineConfig, devices } from "@playwright/test";

/** UI gate. BASE_URL defaults to production; point it at a Vercel preview URL to test a PR. */
export default defineConfig({
  testDir: ".",
  testMatch: "**/*.e2e.mjs",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  fullyParallel: true,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, threshold: 0.2 } },
  use: {
    baseURL: process.env.BASE_URL || "https://dsai-hub.vercel.app",
    locale: "bn-BD",
    timezoneId: "Asia/Dhaka",
    reducedMotion: "reduce",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
