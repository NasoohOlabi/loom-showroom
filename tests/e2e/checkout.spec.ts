import { test, expect } from "@playwright/test"

test("direct checkout keeps a failed order and clears only a confirmed one", async ({ page, baseURL }) => {
  const submitted: unknown[] = []
  const unexpected: string[] = []
  // Stub every write, including the hosted URL when running a live smoke test.
  // Never send an order, access the admin dashboard or rely on private customer data.
  await page.route("**/*", async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (req.method() === "GET" && url.origin === baseURL) return route.continue()
    if (req.method() === "POST" && url.pathname === "/api/orders") {
      submitted.push(req.postDataJSON())
      if (submitted.length === 1) return route.fulfill({ status: 503, json: {} })
      return route.fulfill({
        status: 201,
        json: { id: 27, code: "NW-sample-receipt", whatsapp: "963912345670" },
      })
    }
    unexpected.push(req.method() + " " + url.origin + url.pathname)
    return route.abort()
  })
  await page.goto("/en/c/jasmine/")
  await page.locator('#shop.ready form[data-buy="F-01"] button[type=submit]').click()
  const bag = page.locator("#bag")
  const submit = bag.getByRole("button", { name: "Place order", exact: true })
  await bag.locator("[name=customer]").fill("Example buyer")
  await bag.locator("[name=phone]").fill("123")
  await submit.click()
  await expect(bag.locator("[data-order-error]")).toContainText("valid phone")
  expect(submitted).toHaveLength(0)
  await bag.locator("[name=phone]").fill("000 123 4567")
  await bag.locator("[name=city]").fill("Example city")
  await submit.click()
  await expect(bag.locator("[data-order-error]")).toContainText("Could not confirm")
  await expect(bag.locator(".order-row")).toHaveCount(1)
  await expect(submit).toBeEnabled()
  await submit.click()
  await expect(bag).toBeHidden()
  const toast = page.locator("#notice")
  await expect(toast).toBeVisible()
  await expect(toast.locator("span")).toHaveText("Order received #27")
  await expect(toast).toHaveCSS("background-color", "rgb(18, 98, 68)")
  await expect(page.getByText("NW-sample-receipt")).toHaveCount(0)
  await expect(toast).toBeHidden({ timeout: 6000 })
  await page.locator('.utilities [data-action="bag"]').click()
  await expect(bag.getByRole("button", { name: "Copy last order tracking code" })).toBeVisible()
  await expect(bag.getByRole("link", { name: "Track on WhatsApp" })).toHaveAttribute(
    "href",
    "https://wa.me/963912345670?text=" + encodeURIComponent("What is the status of order #27?"),
  )
  await expect(bag.locator(".order-row")).toHaveCount(0)
  const expected = {
    name: "Example buyer",
    phone: "0001234567",
    city: "Example city",
    note: "",
    session: expect.stringMatching(/^[0-9a-f]{64}$/),
    items: [{ code: "F-01", size: "150", mode: "wholesale", count: 1 }],
  }
  expect(submitted).toEqual([expected, expected])
  expect(submitted[0]).toEqual(submitted[1])
  expect(unexpected).toEqual([])
  const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href]))
  for (const value of [expected.name, expected.phone, expected.city, "NW-sample-receipt"]) {
    expect(stored).not.toContain(value)
  }
})
