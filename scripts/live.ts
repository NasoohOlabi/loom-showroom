import { mkdir, readFile, readdir, writeFile } from "node:fs/promises"
import { extname, sep } from "node:path"
import { siteOrigin } from "./site"
import { securityProblems } from "./security"

const url = siteOrigin()
if (!url.startsWith("https://")) throw Error("Set SITE_ORIGIN to an HTTPS website")
// The build can finish before the edge has activated it. After a deploy,
// check small entry documents first, then verify every byte once.
if (process.argv.includes("--wait-for-release")) {
  const entries = await Promise.all(
    ["/", "/studio/"].map(async (path) => ({
      path,
      file: await readFile("dist" + path + "index.html"),
    })),
  )
  const until = Date.now() + 120000
  for (;;) {
    const matches = await Promise.all(
      entries.map(async ({ path, file }) => {
        const response = await fetch(url + path, { signal: AbortSignal.timeout(15000), redirect: "error" })
        if (!response.ok) return false
        return file.equals(new Uint8Array(await response.arrayBuffer()))
      }),
    )
    if (matches.every(Boolean)) break
    if (Date.now() >= until)
      throw Error(
        "The new release is not visible at " +
          url +
          ". Check the deployment and run bun run audit:live again.",
      )
    console.info("Waiting for the verified storefront and studio to reach the public domain.")
    await Bun.sleep(7000)
  }
}
const results: {
  path: string
  status: number
  bytes: number
  cache: string | null
  encoding: string | null
  edge: string | null
}[] = []
const problems: string[] = []
const redirect = await fetch(url.replace(/^https:/, "http:") + "/", {
  method: "HEAD",
  redirect: "manual",
  signal: AbortSignal.timeout(15000),
})
if (![301, 308].includes(redirect.status) || redirect.headers.get("location") !== url + "/")
  problems.push("HTTP must redirect directly to the configured HTTPS homepage")
const queue = (await readdir("dist", { recursive: true, withFileTypes: true }))
  .filter((e) => e.isFile() && extname(e.name) && e.name !== "_headers" && !e.name.startsWith("."))
  .map((e) =>
    (e.parentPath + sep + e.name)
      .split(sep)
      .join("/")
      .replace(/^dist\//, ""),
  )
  .filter((name) => name !== "404.html")
queue.push("404.html")
async function check(file: string) {
  const missing = file === "404.html"
  const path = missing ? "/missing-for-test/" : "/" + file.replace(/index\.html$/, "")
  const local = await readFile("dist/" + file)
  let response: Response | undefined
  let data: Uint8Array | undefined
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      response = await fetch(url + path, {
        headers: { "Accept-Encoding": "br,gzip" },
        redirect: "error",
        signal: AbortSignal.timeout(25000),
      })
      data = new Uint8Array(await response.arrayBuffer())
      if (response.status < 500) break
    } catch (error) {
      if (attempt === 2) throw error
    }
  }
  if (!response || !data) throw Error("Could not read " + path)
  const status = response.status
  const headers = response.headers
  const cache = headers.get("cache-control")
  const encoding = headers.get("content-encoding")
  const edge = headers.get("x-railway-edge")
  const contentType = headers.get("content-type") || ""
  for (const issue of securityProblems(headers)) problems.push(path + " " + issue)
  if (status !== (missing ? 404 : 200)) problems.push(path + " returned " + status)
  if (!local.equals(data)) problems.push(path + " differs from the verified build")
  if (file === "release.json" && (!contentType.includes("application/json") || cache?.includes("immutable")))
    problems.push(path + " must be a revalidatable JSON marker")
  if (file.endsWith(".html")) {
    if (!contentType.includes("text/html")) problems.push(path + " incorrect HTML type")
    if (!missing && !encoding) problems.push(path + " uncompressed HTML")
  }
  if (file.startsWith("assets/") && !cache?.includes("immutable"))
    problems.push(path + " missing immutable caching")
  if (file.endsWith(".js") && !contentType.includes("javascript")) problems.push(path + " invalid JS type")
  if (file.endsWith(".avif") && !contentType.includes("image/avif"))
    problems.push(path + " invalid AVIF type")
  if (file.endsWith(".pdf") && !contentType.includes("application/pdf"))
    problems.push(path + " invalid PDF type")
  results.push({ path, status, bytes: local.length, cache, encoding, edge })
}
async function worker() {
  for (let file = queue.shift(); file; file = queue.shift()) {
    try {
      await check(file)
    } catch (error) {
      problems.push(file + " " + String(error))
    }
  }
}
await Promise.all([worker(), worker(), worker(), worker()])
await mkdir("artifacts", { recursive: true })
const metadata = {
  site: url,
  checked: new Date().toISOString(),
  httpRedirect: redirect.status,
  results: results.sort((a, b) => a.path.localeCompare(b.path)),
  problems,
}
await writeFile("artifacts/live-files.json", JSON.stringify(metadata, null, 2))
console.log("Fetched", results.length, "files including the 404 page from", url)
if (problems.length) {
  console.error(problems.length, "differences. See artifacts/live-files.json")
  throw Error(problems.slice(0, 8).join("\n"))
}
console.info(
  "Every response matches the build and its security headers. HTTPS redirect, caching and compression passed.",
)
