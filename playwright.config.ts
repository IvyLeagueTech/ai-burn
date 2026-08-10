import { defineConfig } from "@playwright/test";

const dashUrl = process.env.AI_BURN_DASH_URL ?? "http://127.0.0.1:8787";
const skipWebServer = process.env.AI_BURN_E2E_EXTERNAL_DASH === "1";

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 60_000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  use: {
    baseURL: dashUrl,
    trace: "on-first-retry",
  },
  webServer: skipWebServer
    ? undefined
    : {
        command: "bun run build:css && bun run src/dash/server.ts",
        url: dashUrl,
        reuseExistingServer: true,
        timeout: 60_000,
      },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
