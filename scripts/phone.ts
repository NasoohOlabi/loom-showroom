import { chromium, webkit } from "@playwright/test"
import { once } from "node:events"
import { glob, mkdir, writeFile } from "node:fs/promises"
import sharp from "sharp"
import { preview } from "./serve.mjs"

const routes: string[] = []
for await (const file of glob("**/*.html", { cwd: "dist" })) {
  const path = "/" + file.replaceAll("\\", "/").replace(/index\.html$/, "")
  if (path !== "/admin/") routes.push(path)
}
if (!routes.includes("/") || !routes.includes("/en/")) throw Error("Build the showroom first")
routes.sort()
const root = "artifacts/phone-" + Date.now()
console.log(root, routes.length, "routes per phone")
const server = preview(0)
try {
  await once(server, "listening")
  const address = server.address()
  if (!address || typeof address === "string") throw Error("Missing preview address")
  const origin = "http://127.0.0.1:" + address.port
  await Promise.all(
    (
      [
        [chromium, 360, 800],
        [webkit, 390, 844],
      ] as const
    ).map(async ([engine, width, height]) => {
      const dir = root + "/" + engine.name() + "-" + width
      await mkdir(dir, { recursive: true })
      const browser = await engine.launch()
      const report: { name: string; path: string; issues: string[] }[] = []
      try {
        async function capture(path: string, state = "page") {
          const name = String(report.length + 1).padStart(3, "0") + "-" + state
          const issues: string[] = []
          report.push({ name, path, issues })
          const page = await browser.newPage({
            viewport: { width, height },
            isMobile: true,
            hasTouch: true,
            reducedMotion: "reduce",
            serviceWorkers: "block",
          })
          page.setDefaultTimeout(10000)
          page.on("pageerror", (error) => issues.push(error.message))
          try {
            await page.route("**/*", (route) => {
              const url = new URL(route.request().url())
              if (url.origin !== origin) return route.abort()
              if (url.pathname === "/api/chat/history")
                return route.fulfill({ json: { human: false, messages: [] } })
              return route.continue()
            })
            const response = await page.goto(origin + path)
            if (!response?.ok()) throw Error("HTTP " + response?.status())
            await page.locator("#shop.ready, #studio > *").first().waitFor({ state: "attached" })
            if (state === "menu" || state === "search") {
              await page.locator(".mobile-start [data-action=" + state + "]").click()
              if (state === "search") {
                await page.locator("[data-site-search]").fill("F-02")
                await page.locator("[data-search-results] a").first().waitFor()
              } else await page.locator("#menu").waitFor()
            } else if (state === "chat") {
              await page.locator(".chat-entry:visible").first().click()
              await page.locator("#chat input").waitFor()
            } else if (state === "bag" || state === "checkout" || state === "review") {
              await page.locator('form[data-buy="F-01"] button[type=submit]').click()
              await page.locator("#bag [data-line-math]").first().waitFor()
              if (state === "checkout")
                await page.locator("#bag").evaluate((el) => (el.scrollTop = el.scrollHeight))
              if (state === "review") {
                await page.locator("#bag input[name=city]").fill("Aleppo")
                await page.locator("#bag [data-action=preview]").click()
                await page.locator("#review [data-draft]").waitFor()
              }
            }
            if (state === "page") {
              // Gallery tiles mount their pictures only when near the viewport.
              await page.evaluate(async () => {
                const frame = () => new Promise(requestAnimationFrame)
                for (
                  let y = 0;
                  y < document.body.scrollHeight && document.querySelector("template[data-photo]");
                  y += innerHeight
                ) {
                  scrollTo({ top: y, behavior: "instant" })
                  await frame()
                  await frame()
                }
                scrollTo({ top: 0, behavior: "instant" })
                await frame()
              })
              // Empty favourites keep the entire inventory hidden until a save.
              if (await page.locator(":visible > template[data-photo]").count())
                issues.push("Unloaded gallery photos")
            }
            const overflow = await page.evaluate(async () => {
              await Promise.all(
                [...document.images].map((img) => {
                  img.loading = "eager"
                  return img.decode().catch(() => {
                    if (img.currentSrc && img.getClientRects().length && !img.naturalWidth)
                      throw Error("Broken photo: " + img.currentSrc)
                  })
                }),
              )
              await document.fonts.ready
              return document.documentElement.scrollWidth - innerWidth
            })
            if (overflow > 1) issues.push("Horizontal overflow " + overflow + "px")
            if (
              state === "bag" &&
              (await page
                .locator("#bag summary")
                .evaluate(
                  (el) =>
                    el.getBoundingClientRect().bottom >
                    document.querySelector(".bag-foot")!.getBoundingClientRect().top,
                ))
            )
              issues.push("Checkout footer covers seller note")
            await page.screenshot({ path: dir + "/" + name + ".png", animations: "disabled", caret: "hide" })
            if (state === "page")
              await page.screenshot({
                path: dir + "/" + name + "-full.jpg",
                fullPage: true,
                quality: 88,
                animations: "disabled",
              })
          } catch (error) {
            issues.push(String(error))
          } finally {
            await page.close()
          }
          if (issues.length) {
            console.error(width, name, path, issues)
            process.exitCode = 1
          }
          await writeFile(dir + "/manifest.json", JSON.stringify(report, null, 2))
        }
        for (const prefix of ["/", "/en/"]) {
          for (const state of ["menu", "search", "chat"]) await capture(prefix, state)
          for (const state of ["bag", "checkout", "review"]) await capture(prefix + "c/jasmine/", state)
        }
        for (const path of routes) await capture(path)
      } finally {
        await browser.close()
      }
      for (let start = 0; start < report.length; start += 20) {
        const cells = await Promise.all(
          report.slice(start, start + 20).map(async ({ name }, i) => ({
            input: await sharp(dir + "/" + name + ".png")
              .resize(200)
              .png()
              .toBuffer()
              .catch(() =>
                Buffer.from(
                  '<svg width="200" height="440"><rect width="200" height="440" fill="red"/></svg>',
                ),
              ),
            left: (i % 5) * 204,
            top: Math.floor(i / 5) * 450,
          })),
        )
        await sharp({ create: { width: 1020, height: 1800, channels: 3, background: "#aaa" } })
          .composite(cells)
          .jpeg({ quality: 90 })
          .toFile(dir + "/sheet-" + (start + 1) + ".jpg")
      }
    }),
  )
} finally {
  server.close()
}
