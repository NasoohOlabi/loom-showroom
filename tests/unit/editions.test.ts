import { expect, test } from "bun:test"
import { adjustments } from "../../src/studio/pricing"
import source from "../../store.json"
import { checkCollection, collection, say } from "../../src/catalog"
import { makeStore, readEdition, type NewFabric } from "../../src/edition"
import { campaignPath, pathFor, printPath, productPath, routes } from "../../src/routes"
import { readKit, serialize } from "../../src/kit"

const lemon: NewFabric = {
  number: "07",
  art: "lemon",
  width: 160,
  metres: 30,
  retail: 310,
  wholesale: 240,
  name: say("ليمون الشام", "Damascus lemon"),
}
const standard = readEdition(source)
test("a category update rounds unit prices, preserves other categories and replaces old overrides", () => {
  const shop = makeStore(
    readEdition({ ...source, rates: [{ code: "B-01", size: "120×200", wholesale: 1600, retail: 2100 }] }),
  )
  const group = adjustments(shop, "roll", 10)
  expect(group?.changes).toHaveLength(12)
  expect(group?.rates.find((r) => r.code === "F-01" && r.size === "150")).toEqual({
    code: "F-01",
    size: "150",
    retail: 352,
    wholesale: 270,
  })
  expect(group?.rates.find((r) => r.code === "B-01")?.wholesale).toBe(1600)
  const updated = makeStore(readEdition({ ...source, rates: group?.rates }))
  const lower = adjustments(updated, "roll", -10)
  expect(lower?.rates).toHaveLength(13)
  expect(lower?.rates.find((r) => r.code === "F-01" && r.size === "150")?.wholesale).toBe(243)
  expect(adjustments(shop, "all", 10)?.changes).toHaveLength(41)
  for (const n of [-91, 501, 2.1, 0, NaN]) expect(adjustments(shop, "all", n)).toBeNull()
  const max = makeStore(
    readEdition({ ...source, rates: [{ code: "F-01", size: "150", wholesale: 1600, retail: 10000000 }] }),
  )
  expect(adjustments(max, "roll", 1)).toBeNull()
})
test("the public root can open any design while preserving every other buyer journey", () => {
  for (const entrance of ["home", "prints", "order"] as const) {
    const store = makeStore(readEdition({ ...source, entrance, featured: "pomegranate" }))
    const links = routes(store)
    expect(links.get("")?.kind).toBe(entrance === "prints" ? "print" : entrance)
    expect(links.get("order")?.kind).toBe("order")
    expect(links.get("prints")?.kind).toBe("print")
    if (entrance !== "home") expect(links.get("showroom")?.kind).toBe("home")
  }
  expect(() => readEdition({ ...source, entrance: "unknown" })).toThrow()
})
test("routes include every product, collection and campaign for each language", () => {
  const store = makeStore(standard)
  const map = routes(store)
  expect(map.has("")).toBe(true)
  expect(map.has("guide")).toBe(true)
  expect(map.has("order")).toBe(true)
  for (const d of store.prints) {
    expect(map.get(printPath(d))).toEqual({ kind: "print", design: d })
    expect(map.get(campaignPath(d))).toEqual({ kind: "campaign", design: d })
    for (const p of d.items) {
      expect(map.get(productPath(p))).toEqual({ kind: "product", design: d, product: p })
      expect(pathFor("en", productPath(p))).toBe("/en/products/" + p.code.toLowerCase() + "/")
    }
  }
  expect(pathFor("ar", "")).toBe("/")
  expect(pathFor("en", "")).toBe("/en/")
})
test("one change set generates a featured print, new pages, revised rates and no homewear", () => {
  const kit = readKit({
    ...standard,
    homewear: false,
    extras: [lemon],
    featured: "fabric-07",
    rates: [{ code: "F-01", size: "150", retail: 400, wholesale: 290 }],
  })
  const store = makeStore(kit.edition)
  expect(store.products.find((p) => p.code === "F-01")?.variants[0].wholesale).toBe(290)
  expect(collection[0].items[0].variants[0].wholesale).toBe(245)
  expect(store.prints[0]?.id).toBe("fabric-07")
  expect(store.lead.items[0].code).toBe("F-07")
  expect(store.products.some((p) => p.cut === "set")).toBe(false)
  const map = routes(store)
  expect(map.has("homewear")).toBe(false)
  expect(map.has("products/p-01")).toBe(false)
  for (const route of ["products/f-07", "prints/fabric-07", "c/fabric-07"]) expect(map.has(route)).toBe(true)
  expect(readKit(JSON.parse(serialize(kit)))).toEqual(kit)
})
test("a bad change set fails before building", () => {
  const rate = { code: "F-01", size: "150", retail: 320, wholesale: 245 }
  for (const bad of [
    { version: 2 },
    { ink: "__proto__" },
    { brand: say("", "") },
    { brand: say("عربي", "<script>") },
    { featured: "gone" },
    { mode: "wholesaler" },
    { homewear: 1 },
    { rates: [rate, rate] },
    { extras: [lemon, lemon] },
    { extras: [{ ...lemon, number: "01" }] },
    { extras: [{ ...lemon, metres: 0 }] },
    { extras: [{ ...lemon, art: "upload" }] },
    { extras: [{ ...lemon, art: "upload" }], uploads: { "fabric-07": "https://example.com/image.png" } },
    ...[
      { retail: 1 },
      { wholesale: 0 },
      { wholesale: 0.1 },
      { size: "wrong" },
      { code: "unknown" },
      { retail: 10000001 },
    ].map((p) => ({ rates: [{ ...rate, ...p }] })),
  ]) {
    expect(() => readKit({ ...standard, ...bad })).toThrow()
  }
  expect(() => checkCollection([])).toThrow()
  expect(() => checkCollection([...collection, collection[0]])).toThrow()
})
