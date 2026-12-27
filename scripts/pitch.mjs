import { chromium } from "@playwright/test"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import { resolve } from "node:path"
import { once } from "node:events"
import { preview } from "./serve.mjs"
import jsQR from "jsqr"
import sharp from "sharp"

const folder = "meeting/campaign"
await mkdir(folder, { recursive: true })
const workbook = pathToFileURL(resolve("tmp/pdfs/price-pages.html")).href
const browser = await chromium.launch({ timeout: 110000 })
const server = preview(0)
await once(server, "listening")
const base = "http://127.0.0.1:" + server.address().port
try {
  const sheet = await browser.newPage()
  await sheet.goto(workbook, { waitUntil: "load" })
  await sheet.emulateMedia({ media: "print" })
  await sheet.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map((img) => img.decode()))
    for (const body of document.querySelectorAll(".price-page")) {
      if (body.scrollHeight > body.clientHeight + 1) throw Error("Price sheet overflow")
    }
  })
  await sheet.pdf({
    path: "tmp/pdfs/printed.pdf",
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
  })
  await sheet.close()
  for (const lang of process.argv.includes("--sheets-only") ? [] : ["ar", "en"]) {
    const page = await browser.newPage()
    page.setDefaultTimeout(45000)
    const offline = pathToFileURL(resolve("meeting/Nawla.html")).href + "#campaign"
    await page.goto(offline)
    if (lang === "en") await page.locator(".studio-language").click()
    const files = []
    for (const [index, channel, print] of [
      [0, "post", "jasmine"],
      [1, "story", "pomegranate"],
      [2, "counter", "olive"],
    ]) {
      await page.locator("[name=advert]").selectOption(print)
      await page.locator(".segmented button").nth(index).click()
      await page.locator(".direct-url").waitFor()
      const target = await page.locator(".direct-url").getAttribute("href")
      if (!target?.endsWith("/c/" + print + "/?via=" + channel))
        throw Error("Unexpected campaign address " + target)
      const download = page.waitForEvent("download")
      await page.locator(".campaign-art button").click()
      const png = await download
      const path = folder + "/" + png.suggestedFilename()
      await png.saveAs(path)
      const caption = await page.locator("[name=caption]").inputValue()
      files.push(caption.includes(target) ? caption : caption + "\n" + target)
      if (channel !== "story") {
        const { data, info } = await sharp(await readFile(path))
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true })
        const actual = jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data
        if (actual !== target) throw Error("The campaign QR does not link to the selected product " + actual)
      }
      console.log(path, target)
    }
    await writeFile(
      folder + "/captions-" + lang + ".txt",
      "\uFEFF" + files.join("\n\n" + "─".repeat(26) + "\n\n") + "\n",
    )
    await page.close()
  }
  // Also print the customer-facing trade sheet to check the real print control.
  const page = await browser.newPage()
  await page.goto(base + "/order/")
  await page.emulateMedia({ media: "print" })
  await page.evaluate(async () => {
    document.querySelectorAll(".trade-row img").forEach((i) => (i.loading = "eager"))
    await document.fonts.ready
    await Promise.all([...document.querySelectorAll(".trade-row img")].map((img) => img.decode()))
  })
  await page.pdf({ path: "tmp/pdfs/order.pdf", preferCSSPageSize: true, printBackground: true })
  await page.close()
} finally {
  await browser.close()
  server.close()
}
