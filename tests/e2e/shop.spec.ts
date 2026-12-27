import AxeBuilder from "@axe-core/playwright"
import { test, expect, fits, mobile, go, ready } from "./support"

test("the Arabic meeting example totals two jasmine rolls and a pack of four sheet sets", async ({
  page,
}) => {
  await page.setViewportSize(mobile)
  await go(page, "/c/jasmine/?via=post")
  const form = page.locator('form[data-buy="F-01"]')
  await form.locator("[name=count]").fill("2")
  await expect(form.locator("[data-cost]")).toHaveText("14,700 ل.س")
  await form.locator("[type=submit]").click()
  const bag = page.locator("#bag")
  await bag.locator("input[name=city]").fill("حلب")
  await bag.locator("[data-action=preview]").click()
  const draft = page.locator("#review [data-draft]")
  await expect(draft).toHaveValue(/JASMINE-POST/)
  await expect(draft).toHaveValue(/حلب/)
  await go(page, "/order/")
  await page.locator("[data-find]").fill("B-01")
  const selected = page.locator(".trade-row:visible")
  await expect(selected).toHaveCount(1)
  await selected.locator("select").selectOption("160×200")
  await expect(selected.locator("[data-unit-price]")).toHaveText("7,520 ل.س")
  await selected.locator(".add-submit").click()
  await expect(page.locator("[data-summary]")).toContainText("22,220 ل.س")
  await page.locator(".counter-bottom [data-action=bag]").click()
  // Arabic reads across the row from the right. Within a measurement the
  // width still precedes the length from the left.
  const spec = bag.locator("[data-line-spec]").last()
  await expect(spec.locator("[data-line-code]")).toHaveText("B-01")
  const positions = await spec.evaluate((el) => {
    const first = el.querySelector("[data-line-size]")?.firstChild
    if (!first) throw Error("The measurement is missing")
    const position = (text: string) => {
      const start = (first.textContent ?? "").indexOf(text)
      const range = document.createRange()
      range.setStart(first, start)
      range.setEnd(first, start + text.length)
      return range.getBoundingClientRect().x
    }
    return [
      el.querySelector("[data-line-mode]")?.getBoundingClientRect().x,
      position("سم"),
      position("160"),
      position("200"),
      el.querySelector("[data-line-code]")?.getBoundingClientRect().x,
    ]
  })
  expect(positions.every((x, i) => x !== undefined && x > (positions[i - 1] ?? -1))).toBe(true)
  await expect(bag.locator("input[name=city]")).toHaveValue("")
  await bag.locator("[data-action=preview]").click()
  const text = await draft.inputValue()
  expect(text).toContain("• طقم شراشف ياسمين أزرق (B-01)\nقياس \u200e160 × 200 سم · ربطة واحدة (4 أطقم)")
  expect(text).toContain("عرض 150 سم · لفّتان (60 م)")
  expect(await draft.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
  for (const term of ["B-01", "F-01", "150 سم", "60 م", "22,220", "JASMINE-POST"])
    expect(text).toContain(term)
  expect(text).not.toContain("حلب")
})

test("Arabic search handles diacritics, Arabic digits and keyboard navigation", async ({ page }) => {
  await page.setViewportSize(mobile)
  await go(page, "/")
  const menu = page.locator("#menu")
  await page.locator(".mobile-start button[data-action=menu]").click()
  await expect(menu).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(menu).toBeHidden()
  await page.locator(".mobile-start button[data-action=search]").click()
  const input = page.locator("[data-site-search]")
  await expect(input).toBeFocused()
  await input.fill("رُمّان")
  await expect(page.locator("[data-search-results] a")).toHaveCount(3)
  await input.fill("F٠٢")
  await expect(page.locator("[data-search-results] a")).toHaveCount(1)
  await page.locator("[data-search-results] a").click()
  await ready(page)
  await expect(page).toHaveURL(/\/products\/f-02\/$/)
  await page.locator("[data-action=zoom]").click()
  await expect(page.locator("#zoom img")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.locator("#zoom")).toBeHidden()
  await page.locator(".variants a").first().click()
  await ready(page)
  await expect(page.locator("h1")).toContainText("ياسمين أزرق")
})

test("one Products link opens the catalog and its category tabs in both languages", async ({ page }) => {
  for (const [prefix, label] of [
    ["/", "المنتجات"],
    ["/en/", "Products"],
  ] as const) {
    await page.setViewportSize({ width: 1366, height: 850 })
    await go(page, prefix + "homewear/")
    const header = page.locator(".masthead nav a")
    await expect(header).toHaveCount(1)
    await expect(header).toHaveAccessibleName(label)
    await expect(header).toHaveAttribute("href", prefix + "catalog/")
    await expect(header).toHaveAttribute("aria-current", "location")
    await header.click()
    await ready(page)
    await expect(header).toHaveAttribute("aria-current", "page")
    const categories = page.locator(".section-nav nav a")
    await expect(categories).toHaveCount(5)
    await categories.last().click()
    await ready(page)
    await expect(categories.last()).toHaveAttribute("aria-current", "page")
    await expect(page.locator(".tile")).toHaveCount(2)
    await page.setViewportSize(mobile)
    const home = page.locator(".masthead .brand")
    await fits(page)
    const target = await home.boundingBox()
    expect(target?.height).toBeGreaterThanOrEqual(44)
    expect(
      await home.locator("span").evaluate((el) => {
        const text = el.getBoundingClientRect()
        const mark = el.previousElementSibling!.getBoundingClientRect()
        return Math.abs(text.top + text.height / 2 - mark.top - mark.height / 2)
      }),
    ).toBeLessThanOrEqual(2)
    await page.locator(".masthead [data-action=menu]").click()
    const drawer = page.locator(".mobile-nav")
    await expect(drawer.locator("a")).toHaveCount(4)
    await drawer.getByRole("link", { name: label, exact: true }).click()
    await ready(page)
    await expect(categories.first()).toHaveAttribute("aria-current", "page")
    await expect(page.locator(".tiles .tile")).toHaveCount(16)
    await fits(page)
  }
})

test("catalog filters, sort order and bookmarks survive language changes and lazy loading", async ({
  page,
}) => {
  await page.setViewportSize(mobile)
  await go(page, "/catalog/")
  await page.locator("[data-pattern]").selectOption("olive")
  await page.locator("[data-find]").fill("cloth")
  await page.locator("[data-sort]").selectOption("low")
  await expect(page.locator(".tile:visible")).toHaveCount(2)
  await expect(page.locator(".tile:visible").first()).toHaveAttribute("data-item", "F-03")
  await page.locator(".topbar [data-language]").click()
  await ready(page)
  await expect(page.locator("[data-find]")).toHaveValue("cloth")
  await expect(page.locator("[data-pattern]")).toHaveValue("olive")
  await expect(page.locator("[data-sort]")).toHaveValue("low")
  await expect(page.locator(".tile:visible img")).toHaveCount(2)
  await page.locator("[data-find]").fill("unavailable")
  await expect(page.locator("[data-no-results]")).toBeVisible()
  await page.locator("[data-action=reset-filters]").click()
  await expect(page.locator(".tile:visible")).toHaveCount(16)
  await page.locator(".tile").last().scrollIntoViewIfNeeded()
  const last = page.locator(".tile").last().locator("img")
  await expect(last).toBeVisible()
  expect(
    await last.evaluate(async (img) => {
      if (!(img instanceof HTMLImageElement)) return false
      await img.decode()
      return img.naturalWidth > 0
    }),
  ).toBe(true)
  await expect(page).toHaveURL(/\/en\/catalog\/$/)
})

test("same sizes merge, sizes and modes stay separate, quantities never exceed the limit", async ({
  page,
}) => {
  await go(page, "/en/products/f-01/")
  const form = page.locator('form[data-buy="F-01"]')
  const bag = page.locator("#bag")
  const add = async (n: string) => {
    await form.locator("[name=count]").fill(n)
    await form.locator("[type=submit]").click()
    await expect(bag).toBeVisible()
    await bag.locator(".dialog-title button").click()
  }
  await add("1")
  await add("2")
  await expect(bag.locator(".order-row")).toHaveCount(1)
  await expect(bag.locator("[name=count]")).toHaveValue("3")
  await form.locator("[data-mode=retail]").click()
  await add("5")
  await form.locator(".size-options label").last().click()
  await add("999")
  await form.locator("[type=submit]").click()
  await expect(form.locator("[data-buy-error]")).toContainText("999")
  await page.locator(".masthead [data-action=bag]").click()
  await expect(bag.locator(".order-row")).toHaveCount(3)
  const amount = bag.locator("[name=count]").last()
  await amount.fill("0")
  await amount.blur()
  await expect(amount).toHaveValue("999")
  await amount.fill("2")
  await amount.blur()
  await expect(bag.locator("[data-total]")).toHaveText("24,580 SYP")
  await bag.locator(".order-row [data-action=remove]").nth(1).click()
  await expect(bag.locator("[data-total]")).toHaveText("22,980 SYP")
  await page.reload()
  await ready(page)
  await page.locator(".masthead [data-action=bag]").click()
  await expect(bag.locator("[data-total]")).toHaveText("22,980 SYP")
})

test("two tabs on the same origin keep a shared quote current", async ({ page, context }) => {
  await go(page, "/en/products/b-01/")
  const other = await context.newPage()
  await go(other, "/en/order/")
  await page.locator(".details [type=submit]").click()
  await expect(other.locator("[data-summary]")).toContainText("6,800 SYP")
  await other.locator(".masthead [data-action=bag]").click()
  await other.locator("#bag [data-action=plus]").click()
  await expect(page.locator("#bag [data-total]")).toHaveText("13,600 SYP")
  await other.close()
})

test("WhatsApp preview and manual follow-up copy the actual edited text", async ({ page, context }) => {
  // Exercise the Clipboard API with an isolated in-page destination, never touching the presenter's clipboard.
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value: string) => {
          document.body.dataset.copied = value
        },
      },
    })
  })
  await go(page, "/en/c/olive/?via=counter")
  await page.locator(".details [type=submit]").click()
  await page.locator("#bag [data-action=preview]").click()
  await expect(page.locator("[data-draft]")).toHaveValue(/OLIVE-COUNTER/)
  await page.locator("[data-draft]").fill("Edited text")
  await page.locator("[data-action=copy-draft]").click()
  await expect(page.locator("body")).toHaveAttribute("data-copied", "Edited text")
  await page.locator("#review summary").click()
  await page.locator("[data-action=copy-reply]").click()
  await expect(page.locator("body")).toHaveAttribute("data-copied", /F-03/)
})

test("the first mobile order row stays put when prices, script and Arabic fonts arrive separately", async ({
  page,
}) => {
  await page.setViewportSize(mobile)
  const script = Promise.withResolvers<void>()
  const fonts = Promise.withResolvers<void>()
  await page.route(/\.js$/, async (route) => {
    await script.promise
    await route.continue()
  })
  await page.route(/\.woff2$/, async (route) => {
    await fonts.promise
    await route.continue()
  })
  const first = page.locator(".trade-row").first()
  const box = () =>
    first.evaluate(async (el) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const { y, height } = el.getBoundingClientRect()
      return [Math.round(y), Math.round(height)]
    })
  try {
    await page.goto("/order/", { waitUntil: "commit" })
    await page.locator(".counter-bottom").waitFor({ state: "attached" })
    await page.waitForFunction(
      () =>
        document.querySelector("link[rel=stylesheet]") instanceof HTMLLinkElement &&
        document.styleSheets.length > 0,
    )
    await expect(first.locator("[data-unit-price]")).toHaveText("7,350 ل.س")
    await expect(first.locator("[data-quantity]")).toHaveText("7,350 ل.س")
    const initial = await box()
    script.resolve()
    await ready(page)
    expect(await box()).toEqual(initial)
    fonts.resolve()
    await page.evaluate(() => document.fonts.ready)
    expect(await box()).toEqual(initial)
  } finally {
    script.resolve()
    fonts.resolve()
  }
})

test("public catalog, photos and price table stay readable without scripting", async ({
  browser,
  baseURL,
}) => {
  const noJs = await browser.newContext({ javaScriptEnabled: false, baseURL: baseURL || "" })
  const page = await noJs.newPage()
  try {
    await page.goto("/catalog/")
    await expect(page.locator(".tile")).toHaveCount(16)
    await expect(page.locator(".tile img")).toHaveCount(16)
    await expect(page.locator(".plain-nav")).toBeVisible()
    await expect(page.locator(".tile").last().locator("img")).toBeVisible()
    await page.goto("/products/f-01/")
    await page.locator(".details details").last().locator("summary").click()
    await expect(page.locator(".details table")).toContainText("10800")
    await expect(page.locator(".details .add-submit")).toBeHidden()
  } finally {
    await noJs.close()
  }
})

test("printed price sheet includes every visible size and only the selected pricing mode", async ({
  page,
}) => {
  await go(page, "/en/order/")
  await expect(page.locator("body noscript:visible")).toHaveCount(0)
  await page.locator("[data-cut]").selectOption("roll")
  await page.emulateMedia({ media: "print" })
  await expect(page.locator(".trade-row:visible")).toHaveCount(6)
  await expect(page.locator(".printed-rate:visible")).toHaveCount(12)
  await expect(page.locator(".printed-rate:visible [data-at=retail]:visible")).toHaveCount(0)
  await expect(page.locator(".printed-rate:visible").first()).toContainText("7,350 SYP")
  await expect(page.locator(".counter-bottom")).toBeHidden()
  expect((await page.pdf({ preferCSSPageSize: true })).length).toBeGreaterThan(10000)
})

test("small phones and desktop layouts have no horizontal overflow", async ({ page }) => {
  test.setTimeout(240000)
  for (const path of [
    "/",
    "/en/",
    "/catalog/",
    "/prints/pomegranate/",
    "/products/b-01/",
    "/en/products/f-02/",
    "/order/",
    "/en/order/",
    "/guide/",
    "/studio/",
    "/en/studio/#edit",
    "/en/studio/#campaign",
    "/studio/#cost",
  ]) {
    await page.goto(path)
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 })
      await fits(page)
    }
  }
})

test("WCAG A and AA checks cover browsing, the order, draft and studio", async ({ page }) => {
  test.setTimeout(240000)
  const issues: string[] = []
  await page.setViewportSize(mobile)
  const scan = async (label: string) => {
    const data = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze()
    for (const issue of data.violations)
      issues.push(
        label +
          " " +
          issue.id +
          " " +
          JSON.stringify(issue.nodes[0]?.target) +
          " " +
          issue.nodes[0]?.failureSummary,
      )
  }
  for (const path of [
    "/",
    "/catalog/",
    "/order/",
    "/en/prints/",
    "/en/c/jasmine/",
    "/guide/",
    "/studio/",
    "/en/studio/#edit",
    "/studio/#campaign",
    "/en/studio/#cost",
  ]) {
    await page.goto(path)
    await page.evaluate(() => document.fonts.ready)
    await scan(path)
  }
  await go(page, "/products/f-01/")
  await page.locator(".details [type=submit]").click()
  await scan("Order drawer")
  await page.locator("#bag [data-action=preview]").click()
  await scan("WhatsApp draft")
  expect(issues).toEqual([])
})
