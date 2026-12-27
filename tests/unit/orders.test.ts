import { describe, expect, test } from "bun:test"
import source from "../../store.json"
import { collection, itemName, money, sizeText, type Mode } from "../../src/catalog"
import { makeStore, readEdition } from "../../src/edition"
import {
  draft,
  lineFor,
  lineKey,
  pack,
  quantityLabel,
  readSource,
  total,
  unpack,
  type Line,
} from "../../src/order"
import { matches, normalize } from "../../src/client/helpers"
import { monthly } from "../../src/studio/costs"

const store = makeStore(readEdition(source))
const pick = (code: string, size: string, count: number, mode: Mode = "wholesale") => ({
  code,
  size,
  count,
  mode,
})
function line(code: string, size: string, count: number, mode: Mode = "wholesale") {
  const resolved = lineFor(store, pick(code, size, count, mode))
  if (!resolved) throw Error("No matching product")
  return resolved
}
const jasmine = collection[0]
describe("quote calculations", () => {
  test("rolls, cut metres and a four-pack of bedding can share one list", () => {
    const order = [line("F-01", "150", 2), line("F-01", "150", 3, "retail"), line("B-01", "160×200", 1)]
    expect(order.map((x) => [x.units, x.subtotal])).toEqual([
      [60, 14700],
      [3, 960],
      [4, 7520],
    ])
    expect(total(order)).toBe(23180)
    expect(new Set(order.map(lineKey)).size).toBe(3)
    expect(pack(order)).toEqual([
      pick("F-01", "150", 2),
      pick("F-01", "150", 3, "retail"),
      pick("B-01", "160×200", 1),
    ])
    expect(unpack(store, pack(order))).toEqual(order)
  })
  test("wide rolls have their own prices and other prints have different lengths", () => {
    expect(line("F-01", "240", 1).subtotal).toBe(10800)
    expect(line("F-02", "150", 2).units).toBe(50)
    expect(line("F-03", "150", 1).units).toBe(40)
    expect(line("T-02", "140×180", 2).subtotal).toBe(12240)
    expect(line("P-06", "XL", 3, "retail").subtotal).toBe(5760)
    expect(line("B-01", "180×200", 1, "retail").subtotal).toBe(2540)
    expect(line("F-01", "150", 999).units).toBe(29970)
  })
  test("damaged, stale or fabricated saved prices never affect a total", () => {
    const original = pick("F-01", "150", 1)
    for (const data of [
      null,
      [],
      {},
      7,
      "incomplete",
      { ...original, code: "unknown" },
      { ...original, mode: "store" },
      { ...original, size: 150 },
      ...[0, -1, 1.5, NaN, "2", 1000, Infinity].map((count) => ({ ...original, count })),
    ]) {
      expect(lineFor(store, data)).toBeUndefined()
    }
    const saved = [null, original, { ...original, count: 2, units: 1, subtotal: 1 }, pick("???", "none", 3)]
    const updated = makeStore(
      readEdition({ ...source, rates: [{ code: "F-01", size: "150", retail: 350, wholesale: 270 }] }),
    )
    expect(total(unpack(store, saved))).toBe(14700)
    expect(total(unpack(updated, saved))).toBe(16200)
    expect(unpack(store, { saved })).toEqual([])
    expect(
      unpack(makeStore(readEdition({ ...source, homewear: false })), [pick("P-06", "XL", 2)]),
    ).toHaveLength(0)
  })
  test("each price and option resolves in the entire configured shop", () => {
    for (const item of store.products)
      for (const variant of item.variants)
        for (const mode of ["retail", "wholesale"] as const) {
          const row = line(item.code, variant.size, 2, mode)
          expect(row.subtotal).toBe(variant[mode] * 2 * (mode === "retail" ? 1 : item.pack))
          expect(sizeText(item.cut, variant.size, "ar")).not.toHaveLength(0)
          expect(quantityLabel(item, mode, 2, "en")).toContain(String(row.units))
        }
  })
})
describe("localized handoff", () => {
  test("Arabic distinguishes single, dual and plural rolls, packs and individual items", () => {
    const fabric = line("F-01", "150", 1).item
    const bedding = line("B-01", "160×200", 1).item
    expect(quantityLabel(fabric, "wholesale", 1, "ar")).toBe("لفّة واحدة (30 م)")
    expect(quantityLabel(fabric, "wholesale", 2, "ar")).toBe("لفّتان (60 م)")
    expect(quantityLabel(fabric, "wholesale", 3, "ar")).toBe("3 لفّات (90 م)")
    expect(quantityLabel(fabric, "wholesale", 12, "ar")).toBe("12 لفّة (360 م)")
    expect(quantityLabel(bedding, "wholesale", 2, "ar")).toBe("ربطتان (8 أطقم)")
    expect(quantityLabel(bedding, "retail", 2, "ar")).toBe("طقمان")
  })
  const customer = { city: " حلب ", note: " من فضلك نفس دفعة الصباغة " }
  const order: Line[] = [line("F-01", "240", 2), line("B-01", "120×200", 1, "retail")]
  test("structured Arabic WhatsApp text carries the chosen channel and delivery details", () => {
    const ref = readSource(store, { print: "jasmine", channel: "story", other: "ignore" })
    expect(ref).toEqual({ print: "jasmine", channel: "story" })
    const message = draft(store, order, "ar", customer, ref)
    for (const detail of [
      "F-01",
      "عرض 240 سم",
      "60 م",
      "B-01",
      "120 × 200 سم",
      "مفرّق",
      "23,790 ل.س",
      "التوصيل إلى حلب",
      "نفس دفعة الصباغة",
      "JASMINE-STORY",
    ])
      expect(message).toContain(detail)
    expect(message).not.toMatch(/wa\.me|https?:|ignore/)
  })
  test("an English request can omit every optional field", () => {
    const text = draft(store, order, "en", { city: "", note: "" }, null)
    expect(text).toContain("width 240 cm")
    expect(text).toContain("2 rolls (60 m)")
    expect(text).toContain("Estimated total 23,790 SYP")
    expect(text).not.toMatch(/Delivery to|Collection reference|\n\n/)
    for (const channel of ["post", "counter", "story"])
      expect(readSource(store, { print: "jasmine", channel })).not.toBeNull()
    for (const bad of [
      null,
      { print: "jasmine", channel: "__proto__" },
      { print: "unknown", channel: "post" },
      { print: "jasmine", channel: "random" },
    ])
      expect(readSource(store, bad)).toBeNull()
  })
  test("arabic marks, alternative spelling, bilingual names and codes all find the same print", () => {
    expect(normalize("رُمَّــــان")).toBe("رمان")
    for (const q of ["أقمِشَة ياسمين", "jasmine 150", "ياسمين COTTON", "F-٠١", "F01", "رول", "أزرق قماش"])
      expect(matches(q, jasmine.items[0], jasmine)).toBe(true)
    expect(matches("قماش رمان", jasmine.items[0], jasmine)).toBe(false)
    expect(itemName(jasmine.items[0], jasmine, "en")).toBe("Blue jasmine cotton fabric")
    expect(money(7350, "ar")).toBe("7,350 ل.س")
  })
  test("an annual domain fee is amortized, monthly items are not", () => {
    expect(monthly({ domain: 0, workspace: 0, support: 0, advertising: 0 })).toBe(0)
    expect(monthly({ domain: 12, workspace: 5, support: 20, advertising: 100 })).toBe(126)
  })
})
