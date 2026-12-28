import { test, expect } from "@playwright/test"
import { mkdtempDisposableSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { once } from "node:events"
import { randomBytes } from "node:crypto"
import { createApp } from "../../service/chat-server.mjs"
import { register } from "../../service/chat.mjs"
import { inbox } from "../../service/inbox.mjs"

test("a shopper can rate, receive a staff correction, reopen history and track on this device", async ({
  page,
  browser,
  baseURL,
}) => {
  test.skip(Boolean(process.env.SHOP_URL), "Uses a disposable local order service only")
  expect(baseURL).toBe("http://127.0.0.1:4173")
  const dir = mkdtempDisposableSync(join(tmpdir(), "nawla-browser-"))
  const password = randomBytes(24).toString("hex")
  const db = register(dir.path)
  const prev = [process.env.ADMIN_PASSWORD, process.env.OPENAI_API_KEY, process.env.CHAT_PROXY]
  process.env.ADMIN_PASSWORD = password
  process.env.OPENAI_API_KEY = "mocked"
  process.env.CHAT_PROXY = "0"
  let calls = 0
  const send = async () => {
    calls++
    return Response.json({
      status: "completed",
      output: [
        {
          type: "message",
          content: [{ text: JSON.stringify({ action: "answer", reply: "Jasmine is available in blue." }) }],
        },
      ],
    })
  }
  const server = createApp(db, { send: Object.assign(send, { preconnect: () => {} }) })
  const staff = await browser.newPage({ viewport: { width: 1024, height: 740 } })
  try {
    server.listen(0, "127.0.0.1")
    await once(server, "listening")
    const address = server.address()
    if (!address || typeof address === "string") throw Error("Server did not bind")
    const base = "http://127.0.0.1:" + address.port
    const errors: string[] = []
    for (const p of [page, staff]) {
      p.on("pageerror", (err) => errors.push(err.message))
      await p.route("**/*", (route) => {
        const url = new URL(route.request().url())
        if (url.origin === base || url.origin === baseURL) return route.continue()
        errors.push("External request " + url.origin)
        return route.abort()
      })
    }
    await page.route("**/api/**", async (route) => {
      const response = await route.fetch({
        url: base + new URL(route.request().url()).pathname,
        headers: { "Content-Type": "application/json", Origin: "https://nawla.up.railway.app" },
      })
      await route.fulfill({ response })
    })
    await page.goto("/en/c/jasmine/")
    expect(
      await page.evaluate(() =>
        performance.getEntriesByType("resource").some((r) => /\/chat\..+\.js/.test(r.name)),
      ),
    ).toBe(false)
    await page.locator('#shop.ready form[data-buy="F-01"] button[type=submit]').click()
    await page.locator("#bag [name=customer]").fill("Local buyer")
    await page.locator("#bag [name=phone]").fill("0001234567")
    await page.locator("#bag").getByRole("button", { name: "Place order", exact: true }).click()
    await expect(page.locator("#notice")).toContainText("Order received #1")
    await staff.goto(base + "/admin")
    await staff.getByLabel("كلمة المرور").fill(password)
    await staff.getByRole("button", { name: "دخول", exact: true }).click()
    await staff.locator("#orders-tab").click()
    await expect(staff.locator("#list")).toContainText("Local buyer")
    await staff.locator("#list select").selectOption("shipped")
    await expect(staff.locator("#list select")).toHaveAttribute("data-state", "shipped")
    const open = () => page.getByRole("button", { name: "Chat with us" }).click()
    const chat = page.locator("#chat")
    const input = chat.getByRole("textbox")
    const log = chat.getByRole("log")
    await open()
    await chat.getByRole("button", { name: "Track my order" }).click()
    await expect(log).toContainText("Your order has shipped")
    expect(calls).toBe(0)
    await input.fill("Which jasmine print?")
    await input.press("Enter")
    const answer = log.locator(".assistant").last()
    await expect(answer).toContainText("Jasmine is available in blue.")
    await expect(answer.locator("time")).toHaveAttribute("datetime", /T/)
    const dislike = answer.getByRole("button", { name: "Dislike", exact: true })
    await dislike.click()
    await expect(dislike).toHaveAttribute("aria-pressed", "true")
    await staff.locator("#inbox-tab").click()
    // A single conversation should be readable immediately, even before a list click.
    await expect(staff.locator("#messages [data-role=assistant]")).toContainText(
      "Jasmine is available in blue.",
    )
    await expect(staff.locator("#chats button")).toHaveAttribute("aria-current", "true")
    await staff.locator("#response").fill("مسودة")
    await staff.locator("#conversation-filter").selectOption("human")
    await expect(staff.locator("#choose")).toContainText("لا توجد محادثات مطابقة")
    await expect(staff.locator("#room")).toBeHidden()
    await staff.locator("#conversation-filter").selectOption("negative")
    await expect(staff.locator("#response")).toHaveValue("مسودة")
    await staff.locator("#response").clear()
    await expect(staff.locator("#quality")).toContainText("تقييم سلبي1")
    await staff.locator("#chats button").click()
    await staff.locator("#messages button.secondary").click()
    await staff.locator("#response").fill("Blue Jasmine comes in two widths.")
    await staff.locator("#send").click()
    await expect(staff.locator("#switch-mode")).toHaveText("استئناف المساعد")
    await expect(log.locator(".staff")).toContainText("two widths")
    await expect(chat.locator("[data-chat-status]")).toContainText("Staff handling")
    await input.fill("Thank you")
    await input.press("Enter")
    await expect(log.locator(".pending")).toHaveCount(0)
    await staff.locator("#sync").click()
    await expect(staff.locator("#messages")).toContainText("Thank you")
    expect(calls).toBe(1)
    await staff.locator("#switch-mode").click()
    await expect(staff.locator("#switch-mode")).toHaveText("إيقاف المساعد")
    await page.reload()
    await open()
    await expect(log).toContainText("two widths")
    await expect(log.locator(".assistant")).toHaveCount(1)
    await expect(dislike).toHaveAttribute("aria-pressed", "true")
    await input.fill("Blue cotton?")
    await input.press("Enter")
    await expect(log.locator(".assistant time")).toHaveCount(2)
    expect(calls).toBe(2)
    const privateText = await page.evaluate(() =>
      JSON.stringify([localStorage, sessionStorage, location.href]),
    )
    for (const value of ["0001234567", "Local buyer", "NW-", "Blue Jasmine comes in two widths."])
      expect(privateText).not.toContain(value)
    // A newer shopper arriving during a reply must not take over the open room or draft.
    await staff.locator("#conversation-filter").selectOption("all")
    await staff.locator("#response").fill("متابعة الطلب")
    const threads = inbox(db)
    const second = threads.start(randomBytes(32).toString("hex"))
    threads.save(second.id, "customer", "هل يوجد توصيل؟")
    await staff.locator("#sync").click()
    await expect(staff.locator("#chats button").first()).toContainText("هل يوجد توصيل؟")
    await expect(staff.locator("#messages")).toContainText("two widths")
    await expect(staff.locator("#response")).toHaveValue("متابعة الطلب")
    await staff.setViewportSize({ width: 360, height: 740 })
    await staff.locator("#back-to-chats").click()
    await expect(staff.locator("#room")).toBeHidden()
    await staff.locator("#chats button").first().click()
    await expect(staff.locator("#messages")).toContainText("هل يوجد توصيل؟")
    await expect(staff.locator("#response")).toHaveValue("")
    await staff.locator("#back-to-chats").click()
    await staff.locator("#chats button").last().click()
    await expect(staff.locator("#response")).toBeInViewport()
    await expect(staff.locator("#response")).toHaveValue("متابعة الطلب")
    await expect(staff.locator("#messages")).toContainText("two widths")
    expect(await staff.locator("#room").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await staff.locator("#back-to-chats").click()
    await staff.locator("#logout").click()
    await expect(staff.getByLabel("كلمة المرور")).toBeVisible()
    await expect(staff.locator("#messages")).toBeEmpty()
    expect(errors).toEqual([])
  } finally {
    await staff.close()
    await page.close()
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    db.close()
    dir.remove()
    for (const [i, key] of ["ADMIN_PASSWORD", "OPENAI_API_KEY", "CHAT_PROXY"].entries()) {
      if (prev[i] === undefined) delete process.env[key]
      else process.env[key] = prev[i]
    }
  }
})
