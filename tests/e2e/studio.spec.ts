import { readFile } from "node:fs/promises"
import sharp from "sharp"
import jsQR from "jsqr"
import { readKit } from "../../src/kit"
import { test, expect, go } from "./support"

test("category change updates all widths and the campaign in one reversible edit", async ({ page }) => {
  await page.goto("/en/studio/#edit")
  const f = page.frameLocator(".scope iframe")
  await page.locator(".editor-tabs button").nth(1).click()
  await page.locator(".swap-pricing").click()
  await expect(page.locator(".bulk-preview strong")).toContainText("12")
  await page.locator("[name=percent]").fill("0")
  await expect(page.locator(".editor-fields [type=submit]")).toBeDisabled()
  await page.locator("[name=percent]").fill("10")
  await page.locator(".editor-fields [type=submit]").click()
  await expect(f.locator(".trade-row:visible")).toHaveCount(6)
  await expect(f.locator('.trade-row[data-item="F-01"] [data-unit-price]')).toHaveText("8,100 SYP")
  await page.locator(".review-open").click()
  await expect(page.locator(".review-panel tbody tr")).toHaveCount(24)
  await page.keyboard.press("Escape")
  await page.locator("nav a[href='#campaign']").click()
  await expect(page.locator("[name=caption]")).toHaveValue(/270 SYP per metre/)
  await page.locator("nav a[href='#edit']").click()
  await page.locator(".save-state button").click()
  await expect(page.locator(".save-state")).toHaveAttribute("data-modified", "false")
  await page.locator("nav a[href='#campaign']").click()
  await expect(page.locator("[name=caption]")).toHaveValue(/245 SYP per metre/)
})

test("the presenter can change the home page and switch back without publishing", async ({ page }) => {
  await page.goto("/en/studio/")
  const f = page.frameLocator(".scope iframe")
  await page.locator(".directions button").nth(2).click()
  await expect(f.locator(".trade-row")).toHaveCount(16)
  await page.locator(".pick-home button").click()
  await expect(page.locator(".pick-home strong")).toHaveText("The order sheet")
  await page.reload()
  await expect(f.locator("#shop")).toHaveAttribute("data-page", "order")
  await page.locator(".directions button").nth(1).click()
  await page.locator(".pick-home button").click()
  await expect(f.locator(".theme-pomegranate")).toBeVisible()
  await page.locator(".directions button").first().click()
  await expect(f.locator(".hero")).toBeVisible()
  await page.locator(".file-actions button").last().click()
  await expect(page.locator(".pick-home strong")).toHaveText("The storefront")
  await expect(page.locator(".direct-url")).toBeVisible()
})

test("studio produces real PNGs and a QR that decodes to the correct localized landing page", async ({
  page,
  baseURL,
}) => {
  await page.goto("/studio/#campaign")
  await page.locator("[name=advert]").selectOption("pomegranate")
  const button = page.locator(".campaign-art button")
  for (const [index, channel, height] of [
    [0, "post", 1350],
    [1, "story", 1920],
    [2, "counter", 1080],
  ] as const) {
    await page.locator(".segmented button").nth(index).click()
    await expect(button).toBeEnabled()
    await expect(page.locator(".campaign-desk .direct-url")).toHaveAttribute(
      "href",
      baseURL + "/c/pomegranate/?via=" + channel,
    )
    const saved = page.waitForEvent("download")
    await button.click()
    const dl = await saved
    expect(dl.suggestedFilename()).toBe("pomegranate-" + channel + "-ar.png")
    const buf = await readFile(await dl.path())
    const image = sharp(buf)
    const meta = await image.metadata()
    expect(meta.format).toBe("png")
    expect([meta.width, meta.height]).toEqual([1080, height])
    if (channel !== "story") {
      const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      const link = jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data
      expect(link).toBe(baseURL + "/c/pomegranate/?via=" + channel)
    }
  }
  await page.locator(".studio-language").click()
  await expect(page.locator("[name=caption]")).toHaveValue(/Pink pomegranate cotton/)
  await expect(page.locator(".direct-url")).toHaveAttribute(
    "href",
    baseURL + "/en/c/pomegranate/?via=counter",
  )
  await page.locator(".campaign-buttons .studio-primary").click()
  const frame = page.frameLocator(".scope-full iframe")
  await expect(frame.locator(".campaign h1")).toHaveText("Pink pomegranate cotton fabric")
  await frame.locator(".details [type=submit]").click()
  await frame.locator("#bag [data-action=preview]").click()
  await expect(frame.locator("[data-draft]")).toHaveValue(/POMEGRANATE-COUNTER/)
  await page.locator(".full-bar a").click()
  await expect(page.locator("[name=advert]")).toHaveValue("pomegranate")
  await expect(page.locator(".direct-url")).toHaveAttribute(
    "href",
    baseURL + "/en/c/pomegranate/?via=counter",
  )
})

test("one rate change affects the rendered product, cart and campaign, survives export, and stays isolated", async ({
  page,
}) => {
  await page.goto("/en/studio/#edit")
  const frame = page.frameLocator("iframe")
  await page.locator(".editor-tabs button").nth(1).click()
  await page.locator("[name=wholesale]").fill("900")
  await expect(page.locator(".editor-fields button[type=submit]")).toBeDisabled()
  await page.locator("[name=wholesale]").fill("270")
  await page.locator(".editor-fields button[type=submit]").click()
  await expect(frame.locator(".details [data-unit-price]")).toHaveText("8,100 SYP")
  await page.locator(".review-open").click()
  await expect(page.locator(".review-panel tbody")).toContainText("245 SYP")
  await expect(page.locator(".review-panel tbody")).toContainText("270 SYP")
  await page.keyboard.press("Escape")
  await frame.locator(".details [type=submit]").click()
  await expect(frame.locator("#bag [data-total]")).toHaveText("8,100 SYP")
  await page.locator("nav a[href='#campaign']").click()
  await expect(page.locator("[name=caption]")).toHaveValue(/270 SYP per metre/)
  await page.locator("nav a[href='#edit']").click()
  const downloaded = page.waitForEvent("download")
  await page.locator(".file-actions button").first().click()
  const file = await downloaded
  expect(file.suggestedFilename()).toBe("ghabra-changes.json")
  const json = await readFile(await file.path())
  const kit = readKit(JSON.parse(json.toString()))
  expect(kit.edition.rates).toEqual([{ code: "F-01", size: "150", wholesale: 270, retail: 320 }])
  await page.locator(".file-actions button").last().click()
  await expect(page.locator(".save-state")).toHaveAttribute("data-modified", "false")
  await page
    .locator("[name=kit]")
    .setInputFiles({ name: file.suggestedFilename(), mimeType: "application/json", buffer: json })
  await expect(page.locator(".save-state")).toHaveAttribute("data-modified", "true")
  await page.reload()
  await page.locator(".editor-tabs button").nth(1).click()
  await expect(page.locator("[name=wholesale]")).toHaveValue("270")
  await go(page, "/en/products/f-01/")
  await expect(page.locator(".details [data-unit-price]")).toHaveText("7,350 SYP")
  await expect(page.locator(".masthead .bag-count")).toBeHidden()
})

test("custom fabric uploads are resized in the browser and reload from a validated file", async ({
  page,
}) => {
  await page.goto("/en/studio/#edit")
  await page.locator(".editor-tabs button").last().click()
  await page.locator("[name=upload]").setInputFiles("photos/olive-roll.webp")
  await expect(page.locator("[name=new-en]")).toHaveValue("")
  await page.locator("[name=new-en]").fill("Summer olive")
  await page.locator("[name=new-ar]").fill("زيتون الصيف")
  await page.locator(".editor-fields [type=submit]").click()
  const f = page.frameLocator("iframe")
  await expect(f.locator("h1")).toContainText("Summer olive")
  await expect(f.locator(".details [data-unit-price]")).toHaveText("7,200 SYP")
  const dl = page.waitForEvent("download")
  await page.locator(".file-actions button").first().click()
  const json = await readFile(await (await dl).path())
  const data = readKit(JSON.parse(json.toString()))
  expect(data.edition.extras[0]?.art).toBe("upload")
  expect(data.uploads["fabric-07"]).toMatch(/^data:image\/webp;base64,/)
  await page.locator(".file-actions button").last().click()
  const file = page.locator("[name=kit]")
  await file.setInputFiles({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from("{}") })
  await expect(page.locator(".snack")).toContainText("Could not open")
  await expect(page.locator(".save-state")).toHaveAttribute("data-modified", "false")
  await file.setInputFiles({ name: "summer.json", mimeType: "application/json", buffer: json })
  await expect(page.locator(".save-state")).toHaveAttribute("data-modified", "true")
  await expect(f.locator(".fabric-bar .swatch").first()).toContainText("Summer olive")
  await page.locator("nav a[href='#campaign']").click()
  await expect(page.locator(".campaign-art button")).toBeEnabled()
  await expect(page.locator("[name=caption]")).toHaveValue(/Summer olive/)
})

test("local plan costs and per-year estimates respond without a remote calculation", async ({ page }) => {
  await page.goto("/en/studio/#cost")
  const total = page.locator("output")
  await expect(total).toHaveText("$0.00")
  for (const [name, value] of Object.entries({ domain: 12, workspace: 5, support: 20, advertising: 100 })) {
    await page.locator("[name=" + name + "]").fill(String(value))
  }
  await expect(total).toHaveText("$126.00")
  await expect(page.locator(".cost-total")).toContainText("$1,512.00")
  await expect(page.locator(".cost-split")).toContainText("$26.00")
  await page.locator("nav a[href='#edit']").click()
  await page.locator("nav a[href='#cost']").click()
  await expect(total).toHaveText("$126.00")
  await page.locator("[type=reset]").click()
  await expect(total).toHaveText("$0.00")
  await expect(page.locator("[name=advertising]")).toHaveValue("")
})
