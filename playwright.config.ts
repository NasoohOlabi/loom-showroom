import { defineConfig } from "@playwright/test"

const deployed = process.env.SHOP_URL
const local = "http://127.0.0.1:4173"
const baseURL = deployed ? new URL(deployed).origin : local
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 210000,
  expect: { timeout: 20000 },
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL,
    viewport: { width: 1366, height: 850 },
    launchOptions: { timeout: 110000 },
    actionTimeout: 40000,
    navigationTimeout: 70000,
    trace: process.env.TRACE ? "retain-on-failure" : "off",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "firefox", use: { browserName: "firefox" }, testMatch: /journey\.spec\.ts/ },
    { name: "webkit", use: { browserName: "webkit" }, testMatch: /journey\.spec\.ts/ },
  ],
  ...(!deployed && {
    webServer: { command: "node scripts/serve.mjs", url: local, timeout: 30000, reuseExistingServer: false },
  }),
})
