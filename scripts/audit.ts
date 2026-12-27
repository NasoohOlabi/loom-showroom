import { readdir, stat } from "node:fs/promises"
import { extname, join, relative, sep } from "node:path"
import { readKit } from "../src/kit"
import { makeStore } from "../src/edition"
import { routes, pathFor } from "../src/routes"
import { siteOrigin } from "./site"

const base = "dist"
const domain = siteOrigin()
const fromFile = process.argv.indexOf("--kit")
const config = fromFile < 0 ? "store.json" : process.argv[fromFile + 1]
if (!config) throw Error("Expected a kit file path")
const store = makeStore(readKit(await Bun.file(config).json()).edition)
const paths = new Set(["/404.html", "/admin/"])
for (const lang of ["ar", "en"] as const) {
  paths.add(pathFor(lang, "studio"))
  for (const route of routes(store).keys()) paths.add(pathFor(lang, route))
}
const urls = new Set<string>()
const files = new Set<string>()
const bad: string[] = []
const release: unknown = await Bun.file(base + "/release.json").json()
if (typeof release !== "string" || !/^[a-f0-9]{12}$/.test(release)) throw Error("Invalid release marker")
for (const file of await readdir(base, { recursive: true })) {
  const full = join(base, file)
  const metadata = await stat(full)
  if (!metadata.isFile()) continue
  const path = "/" + relative(base, full).split(sep).join("/")
  files.add(path)
  if (!metadata.size) bad.push("Empty file " + path)
  if (/^\/share\//.test(path) && metadata.size > 600000) bad.push("Share image exceeds 600 kB " + path)
  if (path.startsWith("/assets/") && !/\.[0-9a-f]{12}\.[a-z0-9]+$/.test(path))
    bad.push("Asset without fingerprint " + path)
  if (
    ![".avif", ".webp", ".jpg", ".woff2", ".svg", ".css", ".js", ".html", ".txt"].includes(extname(file)) &&
    !["/_headers", "/.loom-output", "/Nawla-prices.pdf", "/release.json"].includes(path)
  )
    bad.push("Unexpected deployment file " + path)
}
let links = 0
for (const path of paths) {
  const file = base + path + (path.endsWith("/") ? "index.html" : "")
  const ar = !path.startsWith("/en/")
  const studio = path.endsWith("/studio/")
  const locale = ar ? 'lang="ar" dir="rtl"' : 'lang="en" dir="ltr"'
  const html = await Bun.file(file).text()
  if (!html.includes("<html " + locale)) bad.push("Direction or language " + path)
  if (!html.includes("noindex")) bad.push("Sample must be marked noindex " + path)
  if (/wa\.me|api\.whatsapp|whatsapp:\/\/|t3-thread|file:\/\/|[A-Z]:[\\/](?:Users|workspaces)/i.test(html))
    bad.push("External recipient or internal reference " + path)
  if (path === "/admin/") {
    const target = "https://nawla-chat-production.up.railway.app/admin"
    if (!html.includes(`content="0;url=${target}"`) || !html.includes(`href="${target}"`))
      bad.push("Invalid admin redirect")
    continue
  }
  if (!studio && !html.includes('id="shop"')) bad.push("No server-rendered shop " + path)
  if (!studio && !html.includes(`<meta name="shop-release" content="${release}"`))
    bad.push("Incorrect release marker " + path)
  if (!studio && (!html.includes('form="checkout"') || !html.includes('id="chat"')))
    bad.push("Missing checkout or shopping assistant " + path)
  if (
    domain &&
    !studio &&
    path !== "/404.html" &&
    (!html.includes('property="og:image" content="' + domain + "/share/") ||
      !html.includes('rel="canonical" href="' + domain + path + '"'))
  )
    bad.push("Social metadata " + path)
  const ids = new Set<string>()
  const local = (url: string | null) => {
    if (!url || url.startsWith("#")) return
    if (domain && url.startsWith(domain + "/")) url = url.slice(domain.length)
    if (!url.startsWith("/") || url.startsWith("//")) {
      bad.push("External resource " + url + " at " + path)
      return
    }
    const clean = url.split(/[?#]/)[0]
    if (clean) urls.add(clean)
    links++
  }
  const parse = new HTMLRewriter().on("*", {
    element(el) {
      const id = el.getAttribute("id")
      if (id) {
        if (ids.has(id)) bad.push("Duplicate #" + id + " at " + path)
        ids.add(id)
      }
      local(el.getAttribute("src"))
      local(el.getAttribute("href"))
      local(el.getAttribute("data-chat-module"))
      if (el.getAttribute("property") === "og:image") local(el.getAttribute("content"))
      for (const attribute of ["srcset", "data-full"]) {
        for (const src of el.getAttribute(attribute)?.split(",") ?? [])
          local(src.trim().split(" ")[0] ?? null)
      }
    },
  })
  await parse.transform(new Response(html)).text()
}
for (const url of urls) {
  if (!files.has(url + (url.endsWith("/") ? "index.html" : ""))) bad.push("Broken target " + url)
}
for (const path of files) {
  if (path.endsWith(".html") && !paths.has(path.replace(/index\.html$/, ""))) bad.push("Orphan " + path)
}
if (bad.length) throw Error(bad.join("\n"))
console.log(
  "Verified",
  paths.size,
  "documents,",
  links,
  "internal references and",
  files.size,
  "static files",
)
