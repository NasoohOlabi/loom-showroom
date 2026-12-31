import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import sharp from "sharp"
import { renderToString } from "preact-render-to-string"
import qrcode from "qrcode-generator"
import { cutOrder, itemName, packText, photoId, type Locale, type Product } from "../src/catalog"
import type { Store } from "../src/edition"
import { pathFor, productPath } from "../src/routes"
import { Blossom } from "../src/view/icons"
import { save } from "./build-lib"
import type { Images } from "../src/media"

const manifest: { images: Images; origin: string; store: Store; printKey: string } =
  await Bun.file(".cache/manifest.json").json()
const { store, origin: shop } = manifest
if (!shop) throw Error("Set SITE_ORIGIN before preparing the printed QR links")
await save("tmp/pdfs/print-key.txt", manifest.printKey)
const style =
  (await readFile("tmp/pdfs/fonts.css", "utf8")) + (await readFile("scripts/price-pages.css", "utf8"))
for (const p of store.products) {
  const image = manifest.images.photos[photoId(p)]
  if (!image) throw Error("Missing photo " + p.code)
  await sharp(resolve("dist" + image.src))
    .resize(p.cut === "roll" ? 280 : 170)
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile("tmp/pdfs/" + p.code + ".jpg")
}
const pages: { lang: Locale; rolls: boolean; products: Product[] }[] = []
for (const lang of ["ar", "en"] as const) {
  for (const rolls of [true, false]) {
    const group = cutOrder.flatMap((cut) =>
      store.products.filter((p) => p.cut === cut && (p.cut === "roll") === rolls),
    )
    const count = rolls ? 6 : 10
    for (let i = 0; i < group.length; i += count)
      pages.push({ lang, rolls, products: group.slice(i, i + count) })
  }
}
// Draw a vector QR directly in the printed page with a four-module quiet zone.
function OrderCode({ href, label }: { href: string; label: string }) {
  const qr = qrcode(0, "M")
  qr.addData(href)
  qr.make()
  const n = qr.getModuleCount()
  let path = ""
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1Z`
    }
  }
  return (
    <a class="order-code" href={href} aria-label={label}>
      <svg viewBox={`-4 -4 ${n + 8} ${n + 8}`} aria-hidden="true">
        <path d={path} fill="currentColor" />
      </svg>
    </a>
  )
}
function Sheet({ lang, rolls, products, index }: (typeof pages)[number] & { index: number }) {
  const ar = lang === "ar"
  const t = (a: string, b: string) => (ar ? a : b)
  const fmt = (n: number) => n.toLocaleString("en-US")
  const each = rolls ? t("للمتر", "per metre") : t("للقطعة", "per item")
  return (
    <section class={"price-page " + (rolls ? "rolls" : "finished")} lang={lang} dir={ar ? "rtl" : "ltr"}>
      <header>
        <div class="wordmark">
          <Blossom size={35} />
          {store.edition.brand[lang]}
        </div>
        <div>
          {t("دمشق", "Damascus")} &nbsp; / &nbsp; {t("كتالوج تجريبي", "Sample catalog")}
        </div>
      </header>
      <div class="title">
        <h1>
          {rolls
            ? t("الأقمشة بالمتر واللفّة", "Cotton by the metre or roll")
            : t("مفروشات وملابس البيت", "Home textiles & homewear")}
        </h1>
        <bdi>{t("ليرة سورية", "Syrian pounds")} &nbsp; · &nbsp; SYP</bdi>
      </div>
      <div class="column band">
        <span>{t("النقشة والرمز", "Print and code")}</span>
        <span>{rolls ? t("العرض", "Width") : t("القياس", "Size")}</span>
        <span>
          {t("مفرّق", "Retail")}
          <small>{each}</small>
        </span>
        <span>
          {t("جملة", "Wholesale")}
          <small>{each}</small>
        </span>
        <span>{rolls ? t("سعر اللفّة", "Roll total") : t("سعر الربطة", "Pack total")}</span>
      </div>
      <div class="entries">
        {products.map((p) => {
          const design = store.prints.find((d) => d.id === p.print)
          const image = manifest.images.photos[photoId(p)]
          if (!design || !image) throw Error("Artwork missing " + p.code)
          const url = shop + pathFor(lang, productPath(p))
          return (
            <article>
              <a class="item" href={url}>
                <img src={p.code + ".jpg"} alt="" />
                <div>
                  <bdi class="code" dir="ltr">
                    {p.code}
                  </bdi>
                  <strong>{rolls ? design.name[lang] : itemName(p, design, lang)}</strong>
                  <small>{packText(p, lang)}</small>
                </div>
              </a>
              <div class="prices">
                {p.variants.map((v) => (
                  <div>
                    <span>
                      {p.cut === "set" ? (
                        v.size
                      ) : (
                        <>
                          <bdi dir="ltr">{v.size.replace("×", " × ")}</bdi> {t("سم", "cm")}
                        </>
                      )}
                    </span>
                    <bdi dir="ltr">{fmt(v.retail)}</bdi>
                    <bdi dir="ltr">{fmt(v.wholesale)}</bdi>
                    <bdi dir="ltr">{fmt(v.wholesale * p.pack)}</bdi>
                  </div>
                ))}
              </div>
            </article>
          )
        })}
      </div>
      <footer>
        <OrderCode href={shop + pathFor(lang, "order")} label={t("طلب سريع", "Quick order")} />
        <strong>{t("امسح الرمز لتجهيز الطلب", "Scan to build your order")}</strong>
        <p>
          {t(
            "الأسعار توضيحية قبل الشحن. أكّد التوفّر مع البائع. لا تُرسل طلبات من هذا النموذج.",
            "Sample prices before delivery. Ask the seller to confirm availability. No orders are sent.",
          )}
        </p>
        <bdi class="page-number" dir="ltr">
          {String(index + 1).padStart(2, "0")} / {String(pages.length).padStart(2, "0")}
        </bdi>
      </footer>
    </section>
  )
}
const html = renderToString(
  <html lang="ar">
    <head>
      <meta charset="utf-8" />
      <title>Ghabra · دليل الأسعار · Price list</title>
      <style dangerouslySetInnerHTML={{ __html: style }} />
    </head>
    <body>
      {pages.map((page, index) => (
        <Sheet {...page} index={index} />
      ))}
    </body>
  </html>,
)
await save("tmp/pdfs/price-pages.html", "<!doctype html>" + html)
await save(
  "tmp/pdfs/pages.json",
  JSON.stringify(
    pages.map((page) => ({
      lang: page.lang,
      href: shop + pathFor(page.lang, "order"),
      links: page.products.map((p) => shop + pathFor(page.lang, productPath(p))),
      codes: page.products.map((p) => p.code),
    })),
  ),
)
