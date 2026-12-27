import assert from "node:assert/strict"
import { access } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { chromium } from "@playwright/test"
import jsQR from "jsqr"
import sharp from "sharp"

const folder = process.argv[2] || "meeting"
const start = pathToFileURL(resolve(folder, "Start.html")).href
const target = new URL("/c/jasmine/?via=post", process.env.SITE_ORIGIN || "https://nawla.up.railway.app")
const browser = await chromium.launch({ timeout: 110000 })
try {
  const page = await browser.newPage({ offline: true })
  const errors = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url())
  })
  await page.goto(start)
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(
      [...document.images].map((img) => {
        img.loading = "eager"
        return img.decode()
      }),
    )
  })
  const links = await page.locator("a").evaluateAll((els) => els.map((el) => el.href))
  const files = new Set(links.filter((s) => s.startsWith("file:")).map((s) => fileURLToPath(s)))
  for (const file of files) await access(file)
  const qr = await page.locator(".scan .qr").screenshot()
  const { data, info } = await sharp(qr).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const decoded = jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data
  assert.equal(decoded, target.href)
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width > 900 ? 960 : 840 })
    const delta = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(delta <= 1, "Guide overflows at " + width)
  }
  const offline = links.find((url) => url.endsWith("Nawla.html#!/c/jasmine/?via=post"))
  assert.ok(offline)
  await page.goto(offline)
  const frame = page.frameLocator("iframe")
  await frame.locator(".campaign .add-submit").click()
  const total = await frame.locator("#bag [data-total]").innerText()
  assert.match(total, /\d/)
  await page.setViewportSize({ width: 1280, height: 880 })
  await page.locator(".full-bar a").click()
  await page.locator(".fresh-session").click()
  for (const [file, name, view, tier] of [
    ["dar-rumman.json", "دار الرمّان", "print", "retail"],
    ["lemon-house.json", "بيت الليمون", "order", "wholesale"],
  ]) {
    await page.locator("[name=kit]").setInputFiles(resolve(folder, "drafts", file))
    await frame.locator('#shop.ready[data-page="' + view + '"][data-tier="' + tier + '"]').waitFor()
    assert.equal((await frame.locator(".masthead .brand").innerText()).trim(), name)
    assert.equal(await page.locator(".direct-url").count(), 0)
    if (view === "order") {
      assert.equal(await frame.locator(".trade-row").count(), 17)
      assert.equal(
        await frame.locator('.trade-row[data-item="F-01"] [data-unit-price]').innerText(),
        "8,100 ل.س",
      )
      assert.equal(
        await frame.locator('.trade-row[data-item="F-07"] [data-unit-price]').innerText(),
        "7,200 ل.س",
      )
    }
  }
  await page.locator(".file-actions button").last().click()
  await page.locator(".direct-url").waitFor()
  assert.deepEqual(errors, [])
  console.info(
    "Offline guide checked at four widths,",
    files.size,
    "linked files, campaign QR and quote total",
    total,
  )
} finally {
  await browser.close()
}
