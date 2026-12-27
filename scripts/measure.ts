import { once } from "node:events"
import { mkdir, writeFile } from "node:fs/promises"
import { chromium } from "@playwright/test"
import { preview } from "./serve.mjs"

declare global {
  interface Window {
    metrics: { lcp: number; cls: number; largest: string }
  }
}

const live = process.env.SHOP_URL
const server = live ? undefined : preview(0)
if (server) await once(server, "listening")
const addr = server?.address()
const base = live
  ? new URL(live).origin
  : "http://127.0.0.1:" + (typeof addr === "object" && addr ? addr.port : 4173)
const connection = {
  offline: false,
  latency: 100,
  downloadThroughput: 1600000 / 8,
  uploadThroughput: 750000 / 8,
}
const runs = Number(process.env.RUNS ?? 3)
if (!Number.isInteger(runs) || runs < 1 || runs > 10) throw Error("Set RUNS between 1 and 10")
const browser = await chromium.launch({ timeout: 90000 })
const profile = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const records = []
const failures = new Set<string>()
try {
  for (const [path, budget] of [
    ["/", 210],
    ["/c/jasmine/?via=post", 255],
    ["/catalog/", 275],
    ["/order/", 200],
    ["/en/", 210],
  ] as const) {
    for (let i = 1; i <= runs; i++) {
      const context = await browser.newContext({
        viewport: { width: profile.width, height: profile.height },
        ...profile,
        serviceWorkers: "block",
      })
      const page = await context.newPage()
      const cdp = await context.newCDPSession(page)
      await cdp.send("Network.enable")
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true })
      await cdp.send("Network.emulateNetworkConditions", connection)
      await page.addInitScript(() => {
        window.metrics = { lcp: 0, cls: 0, largest: "" }
        new PerformanceObserver((list) => {
          for (const row of list.getEntries()) {
            window.metrics.lcp = Math.round(row.startTime)
            if ("url" in row && typeof row.url === "string" && row.url)
              window.metrics.largest = row.url.split("/").pop() || ""
            else window.metrics.largest = "text"
          }
        }).observe({ type: "largest-contentful-paint", buffered: true })
        new PerformanceObserver((list) => {
          for (const row of list.getEntries()) {
            if (
              "hadRecentInput" in row &&
              !row.hadRecentInput &&
              "value" in row &&
              typeof row.value === "number"
            ) {
              window.metrics.cls += row.value
            }
          }
        }).observe({ type: "layout-shift", buffered: true })
      })
      const errors: string[] = []
      page.on("pageerror", (error) => errors.push(error.message))
      page.on("request", (r) => {
        if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== base) errors.push(r.url())
      })
      page.on("response", (r) => {
        if (r.status() >= 400) errors.push(r.url())
      })
      const response = await page.goto(base + path, { waitUntil: "load", timeout: 60000 })
      if (!response?.ok()) throw Error("Failed to load " + path)
      await page.locator("#shop.ready").waitFor()
      await page.evaluate(() => document.fonts.ready)
      await page.waitForLoadState("networkidle")
      await page.waitForFunction(() => window.metrics.lcp > 0)
      const sample = await page.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0]
        if (!(nav instanceof PerformanceNavigationTiming)) throw Error("No navigation timing")
        const entries = [nav, ...performance.getEntriesByType("resource")].filter(
          (e): e is PerformanceResourceTiming => e instanceof PerformanceResourceTiming,
        )
        const files = entries.map((e) => ({
          path: new URL(e.name).pathname,
          body: e.encodedBodySize,
          transfer: e.transferSize,
          initiator: e.initiatorType,
        }))
        const sum = (only: (p: string) => boolean) =>
          files.reduce((n, f) => n + (only(f.path) ? f.body : 0), 0)
        return {
          body: sum(() => true),
          js: sum((p) => p.endsWith(".js")),
          css: sum((p) => p.endsWith(".css")),
          images: sum((p) => /\.(avif|webp|jpg|svg)$/.test(p)),
          fonts: sum((p) => p.endsWith(".woff2")),
          transfer: files.reduce((n, f) => n + f.transfer, 0),
          requests: files.length,
          firstByte: Math.round(nav.responseStart),
          documentReady: Math.round(nav.domContentLoadedEventEnd),
          fcp: Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0),
          ...window.metrics,
          files,
        }
      })
      console.log(
        path,
        "run",
        i,
        "·",
        Math.ceil(sample.body / 1024),
        "KiB encoded ·",
        sample.requests,
        "requests · FCP",
        sample.fcp,
        "ms · LCP",
        sample.lcp,
        "ms · CLS",
        sample.cls.toFixed(3),
        "·",
        sample.largest,
      )
      if (sample.body > budget * 1024 || sample.body === 0)
        failures.add(path + " body outside 1–" + budget + " KiB")
      if (!sample.js || sample.js > 14 * 1024) failures.add(path + " JS outside 1–14 KiB")
      if (!sample.firstByte || !sample.fcp) failures.add(path + " missing navigation or paint timing")
      if (sample.cls > 0.1) failures.add(path + " CLS >0.10")
      for (const error of errors) failures.add(error)
      records.push({ path, run: i, ...sample })
      await context.close()
    }
  }
  await mkdir("artifacts", { recursive: true })
  const dest = "artifacts/" + (live ? "live" : "local") + "-performance.json"
  await writeFile(
    dest,
    JSON.stringify(
      { time: new Date().toISOString(), base, browser: browser.version(), profile, connection, records },
      null,
      2,
    ),
  )
  console.info("Browser timings and file breakdown in " + dest)
} finally {
  await browser.close()
  server?.close()
}
if (failures.size) throw Error([...failures].join("\n"))
