import { test as base, expect, type Page } from "@playwright/test"

export const test = base.extend<{ browserChecks: void }>({
  browserChecks: [
    async ({ page, baseURL }, use) => {
      const issues: string[] = []
      page.on("pageerror", (error) => issues.push(String(error)))
      page.on("response", (response) => {
        if (response.status() >= 400 && !response.url().includes("missing-for-test"))
          issues.push(response.status() + " " + response.url())
      })
      page.on("request", (r) => {
        if (!["GET", "HEAD"].includes(r.method())) issues.push("Unexpected write " + r.url())
        if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== baseURL)
          issues.push("Unexpected external request " + r.url())
      })
      await use()
      expect(issues, "Every page must work without errors, writes or outside resources").toEqual([])
    },
    { auto: true },
  ],
})
export { expect }
export const mobile = { width: 390, height: 844 }
export function ready(page: Page) {
  return expect(page.locator("#shop.ready")).toBeAttached()
}
export async function go(page: Page, path: string) {
  const res = await page.goto(path)
  expect(res?.status()).toBe(200)
  await ready(page)
}
export async function fits(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, "No page overflow at " + page.url()).toBeLessThanOrEqual(1)
}
