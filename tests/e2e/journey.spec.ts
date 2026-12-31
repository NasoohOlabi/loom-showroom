import { pathToFileURL } from "node:url"
import { resolve } from "node:path"
import { test, expect, fits, mobile, go, ready } from "./support"

test("Arabic mobile campaign → quantities → price review → editable inquiry and a seller response", async ({
  page,
}) => {
  await page.setViewportSize(mobile)
  await go(page, "/c/jasmine/?via=story")
  await fits(page)
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl")
  await expect(page.locator("h1")).toContainText("ياسمين أزرق")
  await page.locator(".campaign-jump").click()
  await expect(page.locator(".details [data-mode=wholesale]")).toBeFocused()
  const form = page.locator('form[data-buy="F-01"]')
  await expect(form.locator("[data-unit-price]")).toHaveText("7,350 ل.س")
  await form.locator(".size-options label").last().click()
  await expect(page).toHaveURL(/via=story&size=240/)
  await expect(form.locator("[data-unit-price]")).toHaveText("10,800 ل.س")
  await page.locator(".topbar [data-language]").click()
  await ready(page)
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr")
  await expect(page).toHaveURL(/\/en\/c\/jasmine\/\?via=story&size=240/)
  await expect(form.locator("[data-unit-price]")).toHaveText("10,800 SYP")
  await page.locator(".topbar [data-language]").click()
  await ready(page)
  await form.locator('[data-action="plus"]').click()
  await expect(form.locator("[data-cost]")).toHaveText("21,600 ل.س")
  await form.locator("button[type=submit]").click()
  const bag = page.locator("#bag")
  await expect(bag).toBeVisible()
  await expect(bag.locator("[data-line-math]")).toContainText("60 م")
  await expect(bag.locator("[data-total]")).toHaveText("21,600 ل.س")
  const requests: string[] = []
  page.on("request", (request) => requests.push(request.url()))
  await bag.locator("input[name=city]").fill("حلب")
  await bag.locator("summary").click()
  await bag.locator("textarea").fill("تأكيد موعد التجهيز")
  await bag.locator("[data-action=preview]").click()
  const draft = page.locator("#review [data-draft]")
  await expect(draft).toBeVisible()
  const value = await draft.inputValue()
  for (const term of ["F-01", "240 سم", "60 م", "21,600", "حلب", "تأكيد موعد التجهيز", "JASMINE-STORY"])
    expect(value).toContain(term)
  await draft.fill(value + "\nشكراً جزيلاً")
  await expect(draft).toHaveValue(/شكراً جزيلاً/)
  await page.locator("#review summary").click()
  await expect(page.locator("[data-answer]")).toContainText("F-01")
  await expect(page.locator("[data-answer]")).toContainText("حلب")
  await expect(page.locator('a[href*="wa.me"],a[href*="whatsapp"],a[href^="tel:"]')).toHaveCount(0)
  const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
  const addresses = [page.url(), ...requests].map((url) => decodeURIComponent(url.replaceAll("+", " ")))
  for (const privateText of ["حلب", "تأكيد موعد التجهيز", "شكراً جزيلاً"]) {
    expect(stored).not.toContain(privateText)
    expect(addresses.join("\n")).not.toContain(privateText)
  }
  await page.locator("#review [data-action=bag]").click()
  await bag.locator("[data-action=remove]").click()
  await expect(bag.locator("[data-blank]")).toBeVisible()
})

test("retail metres, a wholesale pack and saved prints survive a real navigation", async ({ page }) => {
  await go(page, "/en/")
  await page.locator(".hero-cta").click()
  await ready(page)
  await expect(page.locator(".tiles .tile")).toHaveCount(6)
  await page.locator('.tile [data-save="F-01"]').click()
  await page.locator('.tile [data-quick="F-01"]').click()
  const quick = page.locator("#quick")
  await quick.locator("[data-mode=retail]").click()
  await quick.locator("[name=count]").fill("3")
  await expect(quick.locator("[data-cost]")).toHaveText("960 SYP")
  await quick.locator("[type=submit]").click()
  await page.locator("#bag .dialog-title [data-action=close]").click()
  await page.locator("[data-saved-link]").click()
  await ready(page)
  await expect(page.locator(".tile:visible")).toHaveCount(1)
  await expect(page.locator('.tile:visible [data-save="F-01"]')).toHaveAttribute("aria-pressed", "true")
  await page.locator('.tile:visible [data-save="F-01"]').click()
  await expect(page.locator("[data-no-results]")).toBeVisible()
  await go(page, "/en/order/")
  await expect(page.locator("#shop")).toHaveAttribute("data-tier", "retail")
  await page.locator(".counter-tools [data-mode=wholesale]").click()
  await page.locator("[data-cut]").selectOption("bed")
  await page.locator("[data-pattern]").selectOption("jasmine")
  const row = page.locator(".trade-row:visible")
  await expect(row).toHaveCount(1)
  await row.locator("select").selectOption("160×200")
  await expect(row.locator("[data-unit-price]")).toHaveText("7,520 SYP")
  // Filtering moves B-01 into the first row. Make sure the pointer actually
  // reaches its Add button before checking the result of one desktop click.
  const addSet = row.getByRole("button", { name: "Add", exact: true })
  await expect
    .poll(
      async () => {
        await addSet.hover()
        return addSet.evaluate((button) => button.matches(":hover"))
      },
      { message: "The filtered bedding row receives the pointer" },
    )
    .toBe(true)
  await addSet.click({ scroll: "none" })
  await expect(row.locator("[data-added]")).toContainText("160 × 200 cm")
  await expect(page.locator("[data-summary]")).toContainText("8,480 SYP")
  await page.locator(".counter-bottom [data-action=bag]").click()
  await expect(page.locator(".order-row")).toHaveCount(2)
  await page.locator("#bag [data-action=preview]").click()
  const text = await page.locator("[data-draft]").inputValue()
  for (const term of ["F-01", "3 m", "Retail", "B-01", "160 × 200 cm", "Wholesale", "4 sets", "8,480 SYP"])
    expect(text).toContain(term)
})

for (const offline of [false, true])
  test(
    (offline ? "offline file" : "hosted studio") +
      " uses the store engine for edits and a full buyer journey",
    async ({ page, context }) => {
      if (offline) await context.setOffline(true)
      await page.goto(offline ? pathToFileURL(resolve("meeting/Nawla.html")).href : "/studio/")
      const frame = page.frameLocator(".scope iframe")
      await expect(frame.locator("#shop.ready")).toBeAttached()
      await expect(frame.locator(".hero img")).toBeVisible()
      expect(
        await frame.locator(".hero img").evaluate(async (el) => {
          if (!(el instanceof HTMLImageElement)) return false
          await el.decode()
          return el.naturalWidth > 0
        }),
      ).toBe(true)
      await page.locator(".directions button").nth(1).click()
      await expect(frame.locator(".theme-pomegranate")).toBeVisible()
      await page.locator(".directions button").nth(2).click()
      await expect(frame.locator(".trade-row")).toHaveCount(16)
      await page.locator("a[href='#edit']").click()
      await page.locator("[name=arabic]").fill("بيت الشام")
      await expect(frame.locator(".masthead .brand")).toContainText("بيت الشام")
      await page.locator(".ink").nth(1).click()
      await expect(frame.locator("#shop")).toHaveAttribute("data-ink", "fig")
      await page.locator(".editor-tabs button").nth(2).click()
      await page.locator(".editor-fields [type=submit]").click()
      await expect(frame.locator("h1")).toContainText("ليمون الشام")
      await expect(frame.locator(".product-title .code")).toHaveText("F-07")
      await page.locator("a[href='#campaign']").click()
      await expect(page.locator("[name=caption]")).toHaveValue(/ليمون الشام/)
      await expect(page.locator(".campaign-art button")).toBeEnabled()
      await expect(page.locator(".direct-url")).toHaveCount(0)
      await page.locator(".campaign-buttons .studio-primary").click()
      await expect(frame.locator(".campaign h1")).toContainText("ليمون الشام")
      await frame.locator(".campaign .add-submit").click()
      await expect(frame.locator("#bag [data-total]")).toHaveText("7,200 ل.س")
      await expect(frame.locator('#bag [form="checkout"], #bag [name=phone]')).toHaveCount(0)
      await frame.locator("#bag [data-action=preview]").click()
      await expect(frame.locator("[data-draft]")).toHaveValue(/FABRIC-07-POST/)
      await page.locator(".full-bar a").click()
      await expect(page.locator(".campaign-desk")).toBeVisible()
      await page.locator("a[href='#designs']").first().click()
      await page.locator(".file-actions button").last().click()
      await expect(frame.locator(".masthead .brand")).toContainText("الغبرة")
      await page.locator(".fresh-session").click()
      await expect(frame.locator(".masthead .bag-count")).toBeHidden()
      if (offline) {
        expect(
          await page.evaluate(
            () => performance.getEntriesByType("resource").filter((x) => /^http/.test(x.name)).length,
          ),
        ).toBe(0)
      }
    },
  )
