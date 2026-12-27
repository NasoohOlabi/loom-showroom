import {
  cuts,
  isMode,
  itemName,
  modeName,
  money,
  packText,
  sizeText,
  type Design,
  type Locale,
  type Mode,
  type Product,
  type Variant,
} from "./catalog"
import { isRecord, type Store } from "./edition"

export type Pick = { code: string; size: string; mode: Mode; count: number }
export type Line = Pick & {
  item: Product
  variant: Variant
  pattern: Design
  units: number
  subtotal: number
}
export const maxCount = 999
export const lineKey = (v: Omit<Pick, "count">) => [v.code, v.size, v.mode].join("/")
export const unitCount = (p: Product, mode: Mode, count: number) =>
  count * (mode === "wholesale" ? p.pack : 1)

/** Shared by the first HTML response and subsequent changes of size or tier. */
export function rateLabel(p: Product, v: Variant, mode: Mode, lang: Locale) {
  const rate = money(v[mode], lang) + " / " + cuts[p.cut].single[lang]
  return mode === "wholesale" ? packText(p, lang) + " · " + rate : rate
}
export function lineFor(store: Store, raw: unknown): Line | undefined {
  if (
    !isRecord(raw) ||
    !isMode(raw.mode) ||
    typeof raw.count !== "number" ||
    !Number.isInteger(raw.count) ||
    raw.count < 1 ||
    raw.count > maxCount
  )
    return
  const item = store.products.find((i) => i.code === raw.code)
  const variant = item?.variants.find((v) => v.size === raw.size)
  const pattern = store.prints.find((d) => d.id === item?.print)
  if (!variant || !item || !pattern) return
  const units = unitCount(item, raw.mode, raw.count)
  return {
    code: item.code,
    size: variant.size,
    count: raw.count,
    mode: raw.mode,
    units,
    item,
    variant,
    pattern,
    subtotal: units * variant[raw.mode],
  }
}
export function unpack(store: Store, raw: unknown): Line[] {
  const lines = new Map<string, Line>()
  if (Array.isArray(raw)) {
    for (const pick of raw.slice(0, store.products.length * 20)) {
      const row = lineFor(store, pick)
      if (row) lines.set(lineKey(row), row)
    }
  }
  return [...lines.values()]
}
export function pack(lines: Pick[]): Pick[] {
  return lines.map(({ code, size, mode, count }) => ({ code, size, mode, count }))
}
export const total = (lines: Line[]) => lines.reduce((acc, r) => acc + r.subtotal, 0)
export function quantityLabel(p: Product, mode: Mode, count: number, lang: Locale) {
  const units = unitCount(p, mode, count)
  const metre = p.cut === "roll"
  if (lang === "ar") {
    const counted = (n: number, single: string, dual: string, plural: string) => {
      if (n === 1) return single + " واحد" + (single.endsWith("ة") ? "ة" : "")
      if (n === 2) return dual
      return n + " " + (n % 100 >= 3 && n % 100 <= 10 ? plural : single)
    }
    const amount = metre
      ? units + " م"
      : p.cut === "table"
        ? counted(units, "مفرش", "مفرشان", "مفارش")
        : counted(units, "طقم", "طقمان", "أطقم")
    if (mode === "retail") return amount
    const box = metre ? counted(count, "لفّة", "لفّتان", "لفّات") : counted(count, "ربطة", "ربطتان", "ربطات")
    return box + " (" + amount + ")"
  }
  const amount = units + " " + (metre ? "m" : cuts[p.cut].single.en + (units > 1 ? "s" : ""))
  if (mode === "retail") return amount
  return count + " " + cuts[p.cut].bulk.en + (count > 1 ? "s" : "") + " (" + amount + ")"
}
export type Contact = { city: string; note: string }
export type Source = { print: string; channel: string }
export const channels = {
  post: { ar: "منشور", en: "Post" },
  story: { ar: "قصة", en: "Story" },
  counter: { ar: "المعرض", en: "Showroom" },
}
export function readSource(store: Store, v: unknown): Source | null {
  if (
    !isRecord(v) ||
    typeof v.print !== "string" ||
    typeof v.channel !== "string" ||
    !Object.hasOwn(channels, v.channel) ||
    !store.prints.some((d) => d.id === v.print)
  )
    return null
  return { print: v.print, channel: v.channel }
}
export const sourceId = (s: Source) => s.print.toUpperCase() + "-" + s.channel.toUpperCase()
export function draft(store: Store, lines: Line[], lang: Locale, details: Contact, source: Source | null) {
  const ar = lang === "ar"
  const city = details.city.trim().slice(0, 60),
    note = details.note.trim().slice(0, 360)
  const brand = store.edition.brand[lang]
  const parts = [
    ar
      ? "مرحبا " + brand + "، ممكن تأكيد السعر والتوفّر لهالطلب؟"
      : "Hello " + brand + ", could you confirm prices and availability for this order?",
  ]
  for (const line of lines) {
    const { item, pattern, mode, count, size, code, subtotal } = line
    const title = itemName(item, pattern, lang)
    const sizeLabel = sizeText(item.cut, size, lang)
    const amount = quantityLabel(item, mode, count, lang)
    const rate = modeName[mode][lang] + " · " + money(subtotal, lang)
    // Lead each Arabic line with Arabic so the mobile editor and chat client
    // both pick the intended paragraph direction, even with a Latin SKU.
    const dimension = ar ? (item.cut === "roll" ? "عرض " : "قياس ") : item.cut === "roll" ? "width " : "size "
    parts.push("• " + title + " (" + code + ")", dimension + sizeLabel + " · " + amount, rate)
  }
  parts.push((ar ? "المجموع التقديري " : "Estimated total ") + money(total(lines), lang))
  if (city) parts.push((ar ? "التوصيل إلى " : "Delivery to ") + city)
  if (note) parts.push(note)
  parts.push(
    ar
      ? "وقدّيش أجرة الشحن وإيمتى ممكن يجهز؟ شكراً."
      : "What would delivery cost, and when could the order be ready? Thank you.",
  )
  if (source) parts.push((ar ? "مرجع التشكيلة " : "Collection reference ") + sourceId(source))
  return parts.join("\n")
}
