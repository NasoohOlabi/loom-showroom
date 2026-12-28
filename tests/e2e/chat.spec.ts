import { test, expect } from "@playwright/test"
test.beforeEach(async ({ page }) => {
  await page.route("**/api/chat/history", (route) => route.fulfill({ json: { human: false, messages: [] } }))
})

test("a temporary chat cooldown keeps the shopper's draft ready to resend", async ({ page }) => {
  const message = "Can you help me place a wholesale order?"
  let attempts = 0
  await page.route("**/api/chat", (route) => {
    expect(route.request().postDataJSON().message).toBe(message)
    if (++attempts === 1) return route.fulfill({ status: 429, headers: { "Retry-After": "1" }, json: {} })
    return route.fulfill({ json: { reply: "You can submit your order from the cart." } })
  })

  await page.goto("/en/")
  await page.getByRole("button", { name: "Chat with us" }).click()
  const chat = page.locator("#chat")
  const input = chat.getByRole("textbox")
  await input.fill(message)
  await input.press("Enter")
  await expect(chat.getByRole("log")).toContainText("Wait a moment, then send your message again.")
  await expect(input).toHaveValue(message)
  await input.press("Enter")
  await expect(chat.getByRole("log")).toContainText("You can submit your order from the cart.")
  await expect(chat.getByText(message, { exact: true })).toHaveCount(1)
  await expect(input).toHaveValue("")
})

test("chat groups messages by hour and reveals individual times on demand", async ({ page }) => {
  const time = new Date(2026, 11, 28, 9, 16).getTime()
  const question = { id: 1, time, role: "customer", text: "Do you have blue jasmine?", rating: 0 }
  const answer = { id: 2, time, role: "assistant", text: "Yes, we do.", rating: 0 }
  const nextHour = new Date(2026, 11, 28, 10, 4).getTime()
  const nextDay = new Date(2026, 11, 29, 10, 12).getTime()
  const followup = { id: 3, time: nextHour, role: "staff", text: "It comes in two widths.", rating: 0 }
  const update = { id: 4, time: nextDay, role: "store", text: "Both widths are in stock.", rating: 0 }
  const messages = [question, answer, followup, update]
  await page.route("**/api/chat", (route) =>
    route.fulfill({ json: { reply: answer.text, messages: [question, answer] } }),
  )
  await page.route("**/api/chat/rate", (route) => route.fulfill({ json: {} }))
  await page.route("**/api/chat/history", (route) => {
    const { after } = route.request().postDataJSON()
    return route.fulfill({ json: { human: false, messages: after ? [] : messages } })
  })

  await page.goto("/en/")
  const launcher = page.getByRole("button", { name: "Chat with us" })
  await launcher.click()
  const chat = page.locator("#chat")
  const input = chat.getByRole("textbox")
  await input.fill(question.text)
  await input.press("Enter")

  const sent = chat.locator('[data-message="1"]')
  const reply = chat.locator('[data-message="2"]')
  const dividers = chat.locator(".chat-hour time")
  const sentTime = sent.locator("time")
  const replyTime = reply.locator("time")
  const sentMessage = sent.getByRole("button", { name: question.text })
  const replyMessage = reply.getByRole("button", { name: answer.text })
  const like = reply.getByRole("button", { name: "Like", exact: true })
  await expect(dividers).toHaveCount(1)
  await expect(dividers.first()).toHaveText(/12\/28\/26.*9:00 AM/)
  await expect(sentTime).toBeHidden()
  await expect(replyTime).toBeHidden()
  await expect(sent.getByRole("button")).toHaveCount(1)
  await sentMessage.click()
  await expect(sentMessage).toHaveAttribute("aria-expanded", "true")
  await expect(sentTime).toBeVisible()
  await expect(sentTime).toHaveText(/^12\/28\/26.*9:16 AM$/)
  await sentMessage.click()
  await expect(sentTime).toBeHidden()
  await replyMessage.press("Space")
  await expect(replyTime).toBeVisible()
  await expect(replyTime).toHaveText(/^12\/28\/26.*9:16 AM$/)
  await replyMessage.press("Enter")
  await expect(replyTime).toBeHidden()
  await expect(reply.getByRole("button", { name: "Dislike", exact: true })).toBeVisible()
  await like.click()
  await expect(like).toHaveAttribute("aria-pressed", "true")
  await expect(replyTime).toBeHidden()

  await page.reload()
  await launcher.click()
  await expect(sentMessage).toBeVisible()
  await expect(sentTime).toBeHidden()
  await expect(reply.getByRole("button")).toHaveCount(3)
  await expect(dividers).toHaveText([/12\/28\/26.*9:00 AM/, /^10:00 AM$/, /12\/29\/26.*10:00 AM/])
  await expect(chat.locator('.chat-hour + [data-message="1"]')).toBeVisible()
  await expect(chat.locator('.chat-hour + [data-message="3"]')).toBeVisible()
  await expect(chat.locator('.chat-hour + [data-message="4"]')).toBeVisible()
})

test("chat confirms a real cart line", async ({ page }) => {
  const time = Date.now()
  await page.route("**/api/chat", (route) =>
    route.fulfill({
      json: {
        action: "add",
        reply: "Review",
        code: "F-01",
        size: "150",
        mode: route.request().postDataJSON().mode,
        count: 2,
        messages: [
          { id: 1, time, role: "customer", text: route.request().postDataJSON().message, rating: 0 },
          { id: 2, time, role: "store", text: "Review", rating: 0 },
        ],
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
  await expect(page.getByRole("button", { name: "Review", exact: true })).toBeVisible()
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

test("a failed restore followed by a send still recovers earlier messages in order", async ({ page }) => {
  const time = Date.now()
  const messages = [
    { id: 1, time, role: "customer", text: "Blue jasmine?", rating: 0 },
    { id: 2, time, role: "assistant", text: "Available in blue.", rating: 0 },
    { id: 3, time, role: "customer", text: "Which widths?", rating: 0 },
    { id: 4, time, role: "assistant", text: "Two widths.", rating: 0 },
  ]
  let fail = true
  let session: string | undefined
  await page.route("**/api/chat/history", (route) => {
    const body = route.request().postDataJSON()
    expect(body.session === session).toBe(true)
    if (fail) return route.abort()
    return route.fulfill({
      json: { human: false, messages: messages.filter((row) => row.id > (body.after ?? 0)) },
    })
  })
  await page.route("**/api/chat", (route) => {
    const body = route.request().postDataJSON()
    const pair = session ? messages.slice(2) : messages.slice(0, 2)
    session ??= body.session
    expect(body.session === session).toBe(true)
    return route.fulfill({ json: { reply: pair[1]!.text, messages: pair } })
  })
  await page.goto("/en/")
  const launcher = page.getByRole("button", { name: "Chat with us" })
  const chat = page.locator("#chat")
  const input = chat.getByRole("textbox")
  await launcher.click()
  await input.fill(messages[0]!.text)
  await input.press("Enter")
  await expect(chat.locator("[data-message]")).toHaveCount(2)
  await page.reload()
  await launcher.click()
  await expect(chat.locator("[data-chat-status]")).toContainText("Retrying")
  await input.fill(messages[2]!.text)
  await input.press("Enter")
  await expect(chat.locator('[data-message="4"]')).toBeVisible()
  fail = false
  await chat.getByRole("button", { name: "Close" }).click()
  await launcher.click()
  await expect(chat.locator(".chat-message")).toHaveText(messages.map((row) => row.text))
  await expect(chat.locator(".chat-hour")).toHaveCount(1)
  await expect(chat.locator("[data-chat-status]")).toBeHidden()
})
