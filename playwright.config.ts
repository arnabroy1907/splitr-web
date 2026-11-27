import { defineConfig, devices } from "@playwright/test"

const slowMo = process.env.SLOW_MO ? Number(process.env.SLOW_MO) : 0

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3000",
    actionTimeout: 15_000,
    trace: "on-first-retry",
    viewport: { width: 1280, height: 800 },
    launchOptions: {
      slowMo,
    },
  },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 60_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
})
