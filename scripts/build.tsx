import { writeFile } from "node:fs/promises"
import { renderToString } from "preact-render-to-string"
import { makeStore, inks } from "../src/edition"
import { readKit } from "../src/kit"
import { photoId, type Locale } from "../src/catalog"
import { pathFor, routes, titleFor, type Context, type Page } from "../src/routes"
import { Storefront } from "../src/view/storefront"
import { Blossom } from "../src/view/icons"
import { fonts, hash, prepareMedia, publish, uploadBytes, socialImage } from "./media"
import { bundle, fresh, safeJson, save, sheet } from "./build-lib"
import { presentation } from "./presentation"
import { siteOrigin } from "./site"
import { securityHeaders } from "./security"

const kitArg = process.argv.indexOf("--kit")
const config = kitArg < 0 ? "store.json" : process.argv[kitArg + 1]
if (!config) throw Error("Expected a kit file path")
const file = Bun.file(config)
if (file.size > 13000000) throw Error("Kit exceeds 13 MB")
const kit = readKit(await file.json())
const settings = kit.edition
const store = makeStore(settings)
const extra = await uploadBytes(kit)
const dest = "dist"
const origin = siteOrigin()
await fresh(dest)
const [images, fontPaths, cssText, js, chatJs] = await Promise.all([
  prepareMedia(dest, extra),
  fonts(dest),
  bundle("src/styles/shop.css"),
  bundle("src/client/public.ts"),
  bundle("src/client/chat.ts", "esm"),
])
const icon = renderToString(<Blossom size={60} />)
  .replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ')
  .replace("currentColor", inks[settings.ink].color)
const [css, script, chatScript] = await Promise.all([
  publish(dest, "shop", "css", sheet(fontPaths) + cssText),
  publish(dest, "shop", "js", js),
  publish(dest, "chat", "js", chatJs),
  writeFile(dest + "/favicon.svg", icon),
])
const languages: Locale[] = ["ar", "en"]
const map = routes(store)
// An exported sheet can only appear alongside the same assortment, prices,
// artwork and public address. A new kit automatically hides an old printout.
const printKey = hash(safeJson({ origin, store, photos: images.photos }))
const sheetFile = Bun.file("output/pdf/Nawla-prices.pdf")
const publishedSheet = await Bun.file("output/pdf/edition.json")
  .json()
  .catch(() => null)
const priceList =
  publishedSheet?.key === printKey &&
  (await sheetFile.exists()) &&
  publishedSheet.digest === hash(await sheetFile.bytes())
if (priceList) await writeFile(dest + "/Nawla-prices.pdf", await sheetFile.bytes())

for (const id of new Set(["bolts", ...store.products.map(photoId)])) {
  await save(dest + "/share/" + id + ".jpg", await socialImage(id, extra[id]))
}

const release = "__SHOP_RELEASE__"
function documentPage(route: string, language: Locale, page: Page) {
  const c: Context = { store, language, images, page, meeting: false, priceList }
  const ar = language === "ar"
  const title = titleFor(c) + " | " + settings.brand[language]
  const description =
    "design" in page
      ? page.design.description[language]
      : ar
        ? "أقمشة قطنية بالمتر واللفّة، وشراشف ومفارش بنقشات من الشام. قارن أسعار الجملة والمفرّق وجهّز طلبك على واتساب."
        : "Printed cotton by the metre or roll, with matching bed and table linen from Damascus. Compare retail and wholesale prices and prepare a WhatsApp inquiry."
  const path = pathFor(language, route)
  const social =
    page.kind === "product"
      ? photoId(page.product)
      : "design" in page
        ? photoId(page.design.items[0])
        : "bolts"
  return (
    "<!doctype html>" +
    renderToString(
      <html lang={language} dir={ar ? "rtl" : "ltr"}>
        <head>
          <meta name="shop-release" content={release} />
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
          <title>{title}</title>
          <meta name="description" content={description} />
          <meta name="robots" content="noindex, nofollow" />
          <meta name="theme-color" content={inks[settings.ink].color} />
          <meta name="referrer" content="no-referrer" />
          <meta property="og:title" content={title} />
          <meta property="og:description" content={description} />
          <meta property="og:type" content="website" />
          <meta property="og:locale" content={ar ? "ar_SY" : "en_GB"} />
          {origin && page.kind !== "missing" && (
            <>
              <meta property="og:image" content={origin + "/share/" + social + ".jpg"} />
              <meta property="og:url" content={origin + path} />
              <link rel="canonical" href={origin + path} />
              {languages.map((lang) => (
                <link rel="alternate" hrefLang={lang} href={origin + pathFor(lang, route)} />
              ))}
              <link rel="alternate" hrefLang="x-default" href={origin + pathFor("ar", route)} />
            </>
          )}
          <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
          <link
            rel="preload"
            href={fontPaths[ar ? "alexandria" : "dm-sans"]}
            as="font"
            type="font/woff2"
            crossorigin="anonymous"
          />
          <link
            rel="preload"
            href={fontPaths[ar ? "aref-ruqaa" : "fraunces"]}
            as="font"
            type="font/woff2"
            crossorigin="anonymous"
          />
          <link rel="stylesheet" href={css} />
          <noscript>
            <style>
              {
                ".js,.mobile-start,.utilities,.full-nav,.pin,.story::before{display:none!important}.head-inner{display:flex;justify-content:center}.trade-row .print-only{display:grid!important;grid-column:1/-1}.story noscript>picture{position:absolute;inset:0;z-index:-2}"
              }
            </style>
          </noscript>
          <script defer src={script} data-chat-module={chatScript} />
        </head>
        <body>
          <Storefront c={c} />
          <script
            type="application/json"
            id="edition"
            dangerouslySetInnerHTML={{ __html: safeJson(settings) }}
          />
          <script
            type="application/json"
            id="thumbnails"
            dangerouslySetInnerHTML={{ __html: safeJson(images.thumbs) }}
          />
        </body>
      </html>,
    )
  )
}

const pages = new Map<string, string>()
for (const [route, page] of map) {
  for (const language of languages) {
    pages.set(dest + pathFor(language, route) + "index.html", documentPage(route, language, page))
  }
}
pages.set(dest + "/404.html", documentPage("", "ar", { kind: "missing" }))
const version = hash([...pages.values()].join(""))
await save(dest + "/release.json", JSON.stringify(version))
for (const [file, html] of pages) await save(file, html.replace(release, version))
const adminUrl = "https://nawla-chat-production.up.railway.app/admin"
await save(
  dest + "/admin/index.html",
  `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${adminUrl}"><title>إدارة الطلبات</title><a href="${adminUrl}">إدارة الطلبات</a></html>`,
)
// Permit social link previews. The noindex tag is on every HTML document.
await save(dest + "/robots.txt", "User-agent: *\nAllow: /\n")
await save(
  dest + "/_headers",
  `/*
  Cache-Control: no-cache, must-revalidate, s-maxage=0
${Object.entries(securityHeaders)
  .map(([name, value]) => `  ${name}: ${value}`)
  .join("\n")}
/assets/*
  Cache-Control: public, max-age=31536000, immutable
`,
)
await presentation({ dest, kit, images, css, cssText, fontPaths, origin })
// The staff service has its own origin. Keep its catalog pictures and typography self-contained.
const adminMedia = []
for (const [family, id, weight] of [
  ["Alexandria", "alexandria", "100 900"],
  ["Ruqaa", "aref-ruqaa", "700"],
] as const) {
  const license = await Bun.file(dest + "/licenses/" + id + ".txt").text()
  const font = await Bun.file(dest + fontPaths[id]).arrayBuffer()
  adminMedia.push(
    `/* ${license.replaceAll("\r\n", "\n")} */\n@font-face{font-family:${family};font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${Buffer.from(font).toString("base64")})}`,
  )
}
for (const product of store.products) {
  const id = photoId(product)
  const thumb = await Bun.file(dest + images.thumbs[id]).arrayBuffer()
  adminMedia.push(
    `.thumb[data-photo="${id}"]{background-image:url(data:image/webp;base64,${Buffer.from(thumb).toString("base64")})}`,
  )
}
await save(".cache/admin-media.css", adminMedia.join("\n"))
await save(".cache/manifest.json", safeJson({ images, script, css, fontPaths, store, printKey, origin }))
console.info(
  "Built",
  map.size * 2,
  "shop pages for",
  store.products.length,
  "products, two studios and meeting/Nawla.html",
)
