import { test, expect } from "@playwright/test"

test("new releases wait for checkout, preserve the cart and cannot cause a refresh loop", async ({
  page,
}) => {
  let checks = 0
  let navigations = 0
  let marker = "bad marker"
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) navigations++
  })
  await page.route("**/release.json", (route) => {
    checks++
    return route.fulfill({ json: marker })
  })
  const check = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")))
  await page.goto("/en/c/jasmine/")
  await expect.poll(() => checks).toBe(1)
  await page.locator('#shop.ready form[data-buy="F-01"] button[type=submit]').click()
  const bag = page.locator("#bag")
  await expect(bag).toBeVisible()
  marker = "f1f2f3f4f5f6"
  await check()
  await expect(bag.locator(".order-row")).toHaveCount(1)
  await page.keyboard.press("Escape")
  await expect(bag).toBeHidden()
  expect(checks).toBe(1)
  await Promise.all([page.waitForEvent("load"), check()])
  await expect.poll(() => checks).toBe(3)
  await expect(page.locator("#shop.ready")).toBeAttached()
  await check()
  await expect.poll(() => checks).toBe(4)
  expect(navigations).toBe(2)
  await page.locator('[data-action="bag"]:visible').first().click()
  await expect(bag.locator(".order-row")).toContainText("F-01")
})
