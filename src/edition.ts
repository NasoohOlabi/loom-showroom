import {
  allProducts,
  checkCollection,
  collection,
  isMode,
  say,
  validPrices,
  type Copy,
  type Design,
  type Mode,
  type Price,
  type Product,
} from "./catalog"

export const inks = {
  indigo: { label: say("نيلي", "Indigo"), color: "#193c82", paper: "#e7eefb" },
  fig: { label: say("توتي", "Mulberry"), color: "#81234b", paper: "#fbe4eb" },
  olive: { label: say("زيتوني", "Olive"), color: "#355239", paper: "#e7eddb" },
  lagoon: { label: say("بحري", "Lagoon"), color: "#006469", paper: "#d7f0ed" },
}
export type Ink = keyof typeof inks
export const entrances = {
  home: say("واجهة الدار", "The storefront"),
  prints: say("دليل النقشات", "The print room"),
  order: say("طلب سريع", "The order sheet"),
}
export type Entrance = keyof typeof entrances
export type RateChange = Price & { code: string; size: string }
export type NewFabric = Price & {
  number: string
  name: Copy
  width: number
  metres: number
  art: "lemon" | "upload"
}
export type Edition = {
  version: 1
  brand: Copy
  featured: string
  ink: Ink
  mode: Mode
  entrance: Entrance
  homewear: boolean
  rates: RateChange[]
  extras: NewFabric[]
}
export function isInk(key: unknown): key is Ink {
  return typeof key === "string" && Object.hasOwn(inks, key)
}
export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}
export function brandText(v: unknown) {
  return typeof v === "string" && v.trim().length > 0 && v.length <= 28 && !/[<>\p{Cc}\p{Cf}]/u.test(v)
    ? v.trim()
    : null
}
export function newId(fabric: NewFabric) {
  return "fabric-" + fabric.number
}
export function fromFabric(fabric: NewFabric): Design {
  const { number, width, metres, name, retail, wholesale } = fabric
  const id = newId(fabric)
  return {
    name,
    number,
    id,
    swatch: [200, 200, 400],
    description: say(
      "قطن مطبوع بعرض " + width + " سم، متاح بالمتر أو بلفّة كاملة بطول " + metres + " م.",
      "Printed cotton, " + width + " cm wide. Order by the metre or by the full " + metres + " m roll.",
    ),
    items: [
      {
        code: "F-" + number,
        print: id,
        cut: "roll",
        pack: metres,
        variants: [{ size: String(width), retail, wholesale }],
      },
    ],
  }
}
function readFabric(raw: unknown): NewFabric {
  if (!isRecord(raw) || !isRecord(raw.name)) throw Error("Invalid fabric")
  const { width, metres, number, retail, wholesale, art } = raw
  const ar = brandText(raw.name.ar),
    en = brandText(raw.name.en)
  if (
    !ar ||
    !en ||
    (art !== "lemon" && art !== "upload") ||
    typeof number !== "string" ||
    !/^\d{2,4}$/.test(number) ||
    typeof width !== "number" ||
    !Number.isInteger(width) ||
    width < 30 ||
    width > 500 ||
    typeof metres !== "number" ||
    !Number.isInteger(metres) ||
    metres < 2 ||
    metres > 500 ||
    typeof retail !== "number" ||
    typeof wholesale !== "number" ||
    !validPrices({ retail, wholesale })
  )
    throw Error("Invalid fabric name, code, size or rates")
  return { number, width, metres, name: { ar, en }, retail, wholesale, art }
}
export function readEdition(value: unknown): Edition {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !isRecord(value.brand) ||
    !isInk(value.ink) ||
    !isMode(value.mode) ||
    typeof value.homewear !== "boolean" ||
    !Array.isArray(value.rates) ||
    value.rates.length > 1000
  )
    throw Error("Invalid edition")
  const ar = brandText(value.brand.ar),
    en = brandText(value.brand.en)
  const entrance = value.entrance ?? "home"
  if (entrance !== "home" && entrance !== "prints" && entrance !== "order")
    throw Error("Invalid starting page")
  const newRows: unknown = value.extras ?? []
  if (!Array.isArray(newRows) || newRows.length > 12) throw Error("Invalid extra fabrics")
  const extras = newRows.map(readFabric)
  const designs = [...collection, ...extras.map(fromFabric)]
  checkCollection(designs)
  const featured = designs.find((d) => d.id === value.featured)?.id
  if (!ar || !en || !featured) throw Error("Invalid name or featured print")
  const seen = new Set<string>()
  const products = allProducts(designs)
  const rates: RateChange[] = value.rates.map((rate: unknown) => {
    if (!isRecord(rate)) throw Error("Invalid rate")
    const p = products.find((p) => p.code === rate.code)
    const v = p?.variants.find((v) => v.size === rate.size)
    const { retail, wholesale } = rate
    if (
      !p ||
      !v ||
      typeof retail !== "number" ||
      typeof wholesale !== "number" ||
      !validPrices({ retail, wholesale })
    )
      throw Error("Invalid rate for " + rate.code)
    const key = p.code + "/" + v.size
    if (seen.has(key)) throw Error("Duplicate rate for " + key)
    seen.add(key)
    return { code: p.code, size: v.size, retail, wholesale }
  })
  return {
    version: 1,
    brand: { ar, en },
    featured,
    ink: value.ink,
    mode: value.mode,
    entrance,
    homewear: value.homewear,
    rates,
    extras,
  }
}

export type Store = {
  edition: Edition
  prints: Design[]
  products: Product[]
  lead: Design
}
export function makeStore(edition: Edition): Store {
  const prints = [...structuredClone(collection), ...edition.extras.map(fromFabric)]
  for (const print of prints) {
    const [fabric, ...rest] = print.items
    if (!edition.homewear) print.items = [fabric, ...rest.filter((p) => p.cut !== "set")]
    for (const p of print.items) {
      for (const variant of p.variants) {
        const rate = edition.rates.find((r) => r.code === p.code && r.size === variant.size)
        if (rate) {
          variant.retail = rate.retail
          variant.wholesale = rate.wholesale
        }
      }
    }
  }
  checkCollection(prints)
  const lead = prints.find((p) => p.id === edition.featured)
  if (!lead) throw Error("Missing featured print")
  const sorted = [lead, ...prints.filter((p) => p !== lead)]
  return { edition, prints: sorted, products: allProducts(sorted), lead }
}
