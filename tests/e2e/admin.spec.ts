import { test, expect } from "@playwright/test"
import { randomBytes } from "node:crypto"
import { once } from "node:events"
import { mkdtempDisposableSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createApp } from "../../service/chat-server.mjs"
import { register } from "../../service/chat.mjs"

test("staff receive stock, sell out, collect payment and cancel on a phone", async ({ page, browser }) => {
  test.skip(Boolean(process.env.SHOP_URL), "Local disposable staff service only")
  const dir = mkdtempDisposableSync(join(tmpdir(), "nawla-admin-"))
  const password = randomBytes(24).toString("hex")
  const previous = process.env.ADMIN_PASSWORD
  process.env.ADMIN_PASSWORD = password
  const db = register(dir.path)
  const server = createApp(db)
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  try {
    server.listen(0, "127.0.0.1")
    await once(server, "listening")
    const address = server.address()
    if (!address || typeof address === "string") throw Error("Server did not bind")
    const url = "http://127.0.0.1:" + address.port + "/admin"
    await page.goto(url)
    const login = async () => {
      await page.getByLabel("كلمة المرور").fill(password)
      await page.locator("#login button").click()
      await expect(page.locator(".chart .day")).toHaveCount(7)
    }
    await login()
    await page.getByLabel("الفترة").selectOption("30")
    await expect(page.locator(".day")).toHaveCount(30)
    await page.locator(".task").filter({ hasText: "منتجات نافدة" }).click()
    await expect(page.locator("#scope")).toHaveValue("empty")
    await page.locator("#create").click()
    const editor = page.locator("#editor")
    const save = async () => {
      await page.locator("#submit").click()
      await expect(editor).toBeHidden()
    }
    await editor.getByLabel("اسم المنتج").fill("منتج الاختبار")
    await editor.getByLabel("رمز المنتج والمقاس").fill("QA/XL")
    await editor.getByLabel("سعر الوحدة").fill("100")
    await save()
    const product = page.locator("#content .stock").filter({ hasText: "QA/XL" })
    await expect(product).toContainText("نفد المخزون")
    await product.getByRole("button", { name: "شراء", exact: true }).click()
    await editor.getByLabel("اسم المورّد").fill("مورّد تجريبي")
    await editor.getByLabel("الكمية").fill("12")
    await editor.getByLabel("تكلفة الوحدة").fill("65")
    await save()
    await expect(product).toContainText("بانتظار الاستلام")
    await product.getByRole("button").click()
    await save()
    await expect(product).toContainText("تم الاستلام")
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator("html")).toHaveAttribute("data-ui", "material")
    const tab = (name: string) => page.locator('[data-page="' + name + '"]').click()
    await tab("stock")
    await expect(product).toContainText("12 قطعة")
    await product.getByRole("button", { name: "حركة مخزون" }).click()
    await editor.getByLabel("نوع الحركة").selectOption("out")
    await editor.getByLabel("الكمية").fill("13")
    await expect(page.locator("#submit")).toBeDisabled()
    await editor.getByLabel("الكمية").fill("2")
    await save()
    await expect(product).toContainText("10 قطعة")
    await tab("sales")
    await page.locator("#create").click()
    await editor.getByLabel("اسم العميل").fill("اختبار الطلب")
    await editor.getByLabel("المدينة").fill("دمشق")
    await editor.locator(".lineitem select").selectOption("QA/XL")
    await editor.getByLabel("الكمية").fill("10")
    await editor.getByRole("button", { name: "إضافة صنف" }).click()
    await editor.locator(".lineitem select").last().selectOption("QA/XL")
    await expect(editor.locator(".lineitem .danger")).toHaveCount(2)
    await editor.getByRole("button", { name: "حذف" }).last().click()
    await expect(editor.locator(".total")).toContainText("1,000")
    await save()
    const order = page.locator("#content .order").first()
    await expect(order).toContainText("اختبار الطلب")
    await order.locator(".name").click()
    await editor.getByLabel("حالة الدفع").selectOption("paid")
    await save()
    await expect(order.locator(".good")).toHaveText("مدفوع")
    await tab("stock")
    await expect(product).toContainText("نفد المخزون")
    await page.reload()
    await login()
    await tab("clients")
    await page.locator("#query").fill("اختبار الطلب")
    await page.getByRole("button", { name: "سجل الطلبات" }).click()
    await editor.locator(".name").click()
    await editor.getByLabel("حالة الطلب").selectOption("cancelled")
    await save()
    await tab("stock")
    await expect(product).toContainText("10 قطعة")
    await product.getByRole("button", { name: "السجل" }).click()
    await expect(page.locator(".movement").first()).toContainText("إلغاء")
    await page.locator("#more").click()
    await page.locator("#shortcuts").getByRole("button", { name: "الإعدادات" }).click()
    await editor.getByLabel("واجهة الهاتف").selectOption("one")
    await expect(page.locator("html")).toHaveAttribute("data-ui", "one")
    await editor.getByRole("button", { name: "إعادة ضبط البيانات التجريبية" }).click()
    await save()
    await tab("stock")
    await expect(product).toHaveCount(0)
    await expect(page.locator("#content .stock")).toHaveCount(41)
    const samsung = await browser.newPage({
      viewport: { width: 360, height: 800 },
      userAgent: "Android SM-S921B SamsungBrowser/26.0",
    })
    await samsung.goto(url)
    await expect(samsung.locator("html")).toHaveAttribute("data-ui", "one")
    await samsung.close()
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
