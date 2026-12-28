import { test, expect } from "@playwright/test"
test.beforeEach(async ({ page }) => {
  await page.route("**/api/chat/history", (route) => route.fulfill({ json: { human: false, messages: [] } }))
})

test("customers can react to replies but not to their own messages", async ({ page }) => {
  const time = Date.now()
  const question = { id: 1, time, role: "customer", text: "Do you have blue jasmine?", rating: 0 }
  const answer = { id: 2, time, role: "assistant", text: "Yes, we do.", rating: 0 }
  const messages = [question, answer]
  await page.route("**/api/chat", (route) => route.fulfill({ json: { reply: answer.text, messages } }))
  await page.route("**/api/chat/history", (route) => route.fulfill({ json: { human: false, messages } }))

  await page.goto("/en/")
  const launcher = page.getByRole("button", { name: "Chat with us" })
  await launcher.click()
  const chat = page.locator("#chat")
  const input = chat.getByRole("textbox")
  await input.fill(question.text)
  await input.press("Enter")

  const sent = chat.locator('[data-message="1"]')
  const reply = chat.locator('[data-message="2"]')
  await expect(sent.locator("time")).toContainText("You")
  await expect(sent.getByRole("button")).toHaveCount(0)
  await expect(reply.getByRole("button", { name: "Like", exact: true })).toBeVisible()
  await expect(reply.getByRole("button", { name: "Dislike", exact: true })).toBeVisible()

  await page.reload()
  await launcher.click()
  await expect(sent).toContainText(question.text)
  await expect(sent.getByRole("button")).toHaveCount(0)
  await expect(reply.getByRole("button")).toHaveCount(2)
})

test("chat confirms a real cart line", async ({ page }) => {
  await page.route("**/api/chat", (route) =>
    route.fulfill({
      json: {
        action: "add",
        reply: "Review",
        code: "F-01",
        size: "150",
        mode: route.request().postDataJSON().mode,
        count: 2,
      },
    }),
  )
  await page.goto("/en/")
  await page.getByText("Chat with us", { exact: true }).filter({ visible: true }).click({ timeout: 4000 })
  await page.locator("#chat input").fill("Add two F-01 width 150")
  await page.locator("#chat input").press("Enter")
  const item = page.locator(".chat-item")
  await expect(item).toContainText("F-01")
  await expect(item).toContainText("2 rolls")
  await expect(page.locator("#bag")).toBeHidden()
  await item.getByRole("button", { name: "Add to order" }).click({ timeout: 4000 })
  await expect(page.locator("#bag")).toBeVisible()
  await expect(page.locator("[data-bag-rows]")).toContainText("F-01")
})

test("Arabic mobile chat keeps the composer visible and tracking codes out of the conversation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const code = "NW-" + "a".repeat(32)
  const requests: string[] = []
  await page.route("**/api/chat", (route) => {
    const body = route.request().postDataJSON()
    if (body.shortcut === 2)
      return route.fulfill({
        json: { action: "track", state: "unknown", reply: "افتح المحادثة من جهاز الشراء" },
      })
    requests.push(body.message)
    expect(body.history.join(" ")).not.toContain(code)
    return route.fulfill({
      json: body.message === code ? { state: "shipped" } : { action: "answer", reply: "قماش ".repeat(100) },
    })
  })
  await page.goto("/")
  await page.getByRole("button", { name: "تحدث معنا" }).click()
  const chat = page.locator("#chat")
  const input = chat.getByRole("textbox")
  const log = chat.getByRole("log")
  await expect(chat).toBeInViewport({ ratio: 1 })
  await expect(input).toHaveCSS("direction", "rtl")
  await chat.getByRole("button", { name: "تتبّع طلبي" }).click()
  await expect(log).toContainText("جهاز الشراء")
  await expect(log).not.toContainText("NW-")
  await expect(input).toBeFocused()
  expect(requests).toEqual([])
  await input.fill(code)
  await expect(input).toHaveCSS("direction", "ltr")
  await input.press("Enter")
  await expect(log).toContainText("تم الشحن")
  await expect(log).not.toContainText(code)
  await expect(input).toHaveCSS("direction", "rtl")
  await page.setViewportSize({ width: 320, height: 360 })
  await input.fill("شو أنواع الأقمشة؟")
  await chat.getByRole("button", { name: "إرسال" }).click()
  await expect(log).toContainText("قماش")
  expect(await log.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  await expect(input).toBeInViewport({ ratio: 1 })
  await page.keyboard.press("Escape")
  await expect(chat).toBeHidden()
})

test("comparison shortcut supplies context and chat survives closing", async ({ page }) => {
  await page.route("**/api/chat", (route) =>
    route.fulfill({
      json: {
        action: "answer",
        reply: route.request().postDataJSON().shortcut === 0 ? "Describe their patterns" : "Both are cotton.",
      },
    }),
  )
  await page.goto("/en/")
  const launcher = page.getByRole("button", { name: "Chat with us" })
  await launcher.click()
  const chat = page.locator("#chat")
  await chat.getByRole("button", { name: "Compare two products" }).click()
  await expect(chat.getByRole("log")).toContainText("patterns")
  await chat.getByRole("textbox").fill("Blue jasmine and pink pomegranate")
  const request = page.waitForRequest("**/api/chat")
  await chat.getByRole("textbox").press("Enter")
  expect((await request).postDataJSON().history).toEqual([
    "Compare two products",
    expect.stringContaining("patterns"),
  ])
  await expect(chat.getByRole("log")).toContainText("Both are cotton.")
  await chat.getByRole("button", { name: "Close" }).click()
  await launcher.click()
  await expect(chat.getByRole("log")).toContainText("Both are cotton.")
})
