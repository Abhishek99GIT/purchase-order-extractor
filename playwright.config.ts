import { defineConfig } from "@playwright/test";

/**
 * Browser tests of the main flows, against a running app (start.bat, dev.bat, or Docker in CI).
 *   npm run e2e                    -> http://127.0.0.1:3000, database from .env
 *   E2E_BASE_URL / E2E_DATABASE_URL to point elsewhere.
 * Test data is labelled "E2E-..." and removed again afterwards (see e2e/global-setup.ts).
 */
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1, // one app and one database
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000",
    // Locally: the installed Chrome (no browser download). CI installs Playwright's Chromium.
    channel: process.env.CI ? undefined : "chrome",
    // Traces only in CI: on Windows, tracing makes the test runner crash on exit (after passing).
    trace: process.env.CI ? "retain-on-failure" : "off",
    screenshot: "only-on-failure",
  },
});
