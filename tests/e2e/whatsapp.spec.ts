import { test, expect } from "@playwright/test"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { mkdtempDisposableSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { register } from "../../service/chat.mjs"
import { createApp } from "../../service/chat-server.mjs"
import { sessions } from "../../service/whatsapp.mjs"

test("WhatsApp pairing, isolated practice, takeover, failed send and mobile handoff", async ({ page }) => {
  test.skip(Boolean(process.env.SHOP_URL), "Disposable WhatsApp fixture only")
  const dir = mkdtempDisposableSync(join(tmpdir(), "nawla-wa-"))
  const db = register(dir.path)
  const previous = process.env.ADMIN_PASSWORD
  const password = randomUUID()
  process.env.ADMIN_PASSWORD = password
  const status: { enabled: boolean; qr?: string; number?: string } = {
    enabled: true,
    qr: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100"/></svg>',
    ).toString("base64"),
  }
  const sent: string[] = []
  const wa = sessions(
    db,
    status,
    async () => "رد المساعد",
    async (_account: string, chat: string, text: string) => {
      sent.push(chat + " " + text)
      return text !== "failed"
    },
  )
  const server = createApp(db, { wa })
  const errors: string[] = []
  page.on("pageerror", (err) => errors.push(err.message))
  try {
    server.listen(0, "127.0.0.1")
    await once(server, "listening")
    const address = server.address()
    if (!address || typeof address === "string") throw Error("Server did not bind")
    const base = "http://127.0.0.1:" + address.port
    expect(
      (await page.request.post(base + "/api/admin/whatsapp", { data: { action: "view" } })).status(),
    ).toBe(401)
    await page.goto(base + "/admin")
    await page.getByLabel("كلمة المرور").fill(password)
    await page.locator("#login button").click()
    await page.locator("#wa-tab").click()
    await expect(page.locator("#wa-setup img")).toBeVisible()
    await page.locator("#wa-sample").click()
    await expect(page.locator("#wa-log")).toContainText("الياسمين")
    const input = page.locator("#wa-text")
    const send = page.locator("#wa-send")
    await input.fill("تجربة")
    await send.click()
    await expect(page.locator("#wa-log")).toContainText("تجربة")
    expect(sent).toEqual([])
    delete status.qr
    status.number = "963912345670"
    const alice = { id: "a", phone: "963911111111", chat: "1234567@lid", text: "هل المنتج متوفر؟" }
    await wa.incoming(alice)
    await page.locator("#wa-sample").click()
    const first = page.locator("#wa-contacts button").first()
    await first.click()
    await expect(page.locator("#wa-log")).toContainText("رد المساعد")
    await page.locator("#wa-take").click()
    await expect(page.locator("#wa-mode")).toHaveText("الفريق")
    await wa.incoming({ ...alice, id: "b", text: "جديد" })
    await page.locator("#wa-config").click()
    await page.locator("#wa-check").click()
    await expect(page.locator("#wa-log")).toContainText("جديد")
    await page.locator("#wa-auto").click()
    await expect(page.locator("#wa-status")).toContainText("الرد اليدوي")
    await page.locator("#wa-auto").click()
    await expect(page.locator("#wa-status")).toContainText("المساعد يعمل")
    await page.locator("#wa-config").click()
    await page.setViewportSize({ width: 360, height: 800 })
    await expect(send).toBeInViewport({ ratio: 1 })
    await expect(input).toBeInViewport({ ratio: 1 })
    await input.fill("failed")
    await send.click()
    await expect(page.locator("#wa-error")).toContainText("تعذّر تأكيد الإرسال")
    await expect(input).toHaveValue("failed")
    await expect(page.locator("#wa-log")).not.toContainText("failed")
    await input.fill("تم التأكيد")
    await send.click()
    await expect(page.locator("#wa-log")).toContainText("تم التأكيد")
    await page.locator("#wa-take").click()
    await expect(page.locator("#wa-mode")).toHaveText("المساعد")
    await page.locator("#wa-back").click()
    await expect(first).toContainText("تم التأكيد")
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360)
    expect(sent).toEqual(["1234567@lid رد المساعد", "1234567@lid failed", "1234567@lid تم التأكيد"])
    expect(errors).toEqual([])
  } finally {
    await page.close()
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    db.close()
    dir.remove()
    if (previous === undefined) delete process.env.ADMIN_PASSWORD
    else process.env.ADMIN_PASSWORD = previous
  }
})
