import { readFile } from "node:fs/promises"
import type { Kit } from "../src/kit"
import type { Images } from "../src/media"
import type { Payload } from "../src/studio/data"
import { bundle, safeJson, save, sheet } from "./build-lib"
import { fontList, publish } from "./media"

type Build = {
  dest: string
  kit: Kit
  images: Images
  css: string
  cssText: string
  fontPaths: Record<string, string>
  origin: string
}

export async function presentation({ dest, kit, images, css, cssText, fontPaths, origin }: Build) {
  const [js, style, preact, render] = await Promise.all([
    bundle("src/studio/main.tsx"),
    bundle("src/studio/styles.css"),
    readFile("node_modules/preact/LICENSE", "utf8"),
    readFile("node_modules/preact-render-to-string/LICENSE", "utf8"),
  ])
  const qr =
    "QR Code Generator for JavaScript\nCopyright (c) 2009 Kazuhiko Arase\n" +
    "The word 'QR Code' is a registered trademark of DENSO WAVE INCORPORATED.\n\n" +
    preact.slice(preact.indexOf("Permission is hereby granted"))
  const license = "Preact\n" + preact + "\n\nPreact render to string\n" + render + "\n\n" + qr
  const [jsPath, cssPath] = await Promise.all([
    publish(dest, "studio", "js", js),
    publish(dest, "studio", "css", sheet(fontPaths) + style),
    save(dest + "/licenses/studio.txt", license),
  ])
  const payload: Payload = { defaults: kit, images, styles: { kind: "link", href: css }, origin }
  async function embed(path: string, mime: string) {
    return "data:" + mime + ";base64," + (await readFile(dest + path)).toString("base64")
  }
  async function inlineImages() {
    const photos: Images["photos"] = {},
      thumbs: Images["thumbs"] = {}
    for (const [id, pic] of Object.entries(images.photos)) {
      // Some meeting browsers cannot decode AVIF in a canvas. A portable
      // document needs one format that works for both the shop and poster.
      photos[id] = {
        width: pic.width,
        height: pic.height,
        src: await embed(pic.src, "image/webp"),
        sources: [],
      }
    }
    for (const [id, url] of Object.entries(images.thumbs)) thumbs[id] = await embed(url, "image/webp")
    return { photos, thumbs }
  }
  const doc = (ar: boolean, head: string, body: string, model: Payload, notices = "") => {
    return (
      '<!doctype html><html lang="' +
      (ar ? 'ar" dir="rtl' : 'en" dir="ltr') +
      '"><head>' +
      '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">' +
      "<title>" +
      (ar ? "استوديو العرض" : "Pitch studio") +
      " · Ghabra</title>" +
      head +
      "</head>" +
      '<body><div id="studio"></div><noscript>فعّل JavaScript لاستخدام الاستوديو. Enable JavaScript for the studio.</noscript>' +
      '<script id="payload" type="application/json">' +
      safeJson(model) +
      "</script>" +
      body +
      notices +
      "</body></html>"
    )
  }
  const head =
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="' + cssPath + '">'
  const body = '<script src="' + jsPath + '"></script>'
  await save(dest + "/studio/index.html", doc(true, head, body, payload))
  await save(dest + "/en/studio/index.html", doc(false, head, body, payload))

  // This companion file is kept out of the web deployment. It opens from disk using the same views.
  const dataFonts: Record<string, string> = {}
  let allLicenses = license
  for (const [name] of fontList) {
    const url = fontPaths[name]
    if (!url) throw Error("No font " + name)
    dataFonts[name] = await embed(url, "font/woff2")
    allLicenses += "\n\n" + name + "\n" + (await readFile(dest + "/licenses/" + name + ".txt", "utf8"))
  }
  const type = sheet(dataFonts)
  const portable: Payload = {
    defaults: kit,
    images: await inlineImages(),
    origin,
    styles: { kind: "inline", text: type + cssText },
  }
  await save(
    "meeting/Nawla.html",
    doc(
      true,
      "<style>" + type + style + "</style>",
      "<script>" + js.replace(/<\/script/gi, "<\\/script") + "</script>",
      portable,
      '<script type="application/json" id="licenses">' + safeJson(allLicenses) + "</script>",
    ),
  )
}
