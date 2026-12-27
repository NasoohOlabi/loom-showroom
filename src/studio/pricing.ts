import { type Cut, validPrices } from "../catalog"
import { type RateChange, type Store } from "../edition"

export function adjustments(store: Store, category: Cut | "all", percent: number) {
  if (!Number.isInteger(percent) || percent < -90 || percent > 500 || percent === 0) return null
  const rounded = (n: number) => Math.round((n * (100 + percent)) / 100)
  const affected = store.products.filter((p) => category === "all" || p.cut === category)
  const changes = affected
    .flatMap((item) =>
      item.variants.map((before) => {
        const after: RateChange = {
          code: item.code,
          size: before.size,
          retail: rounded(before.retail),
          wholesale: rounded(before.wholesale),
        }
        return { item, before, after }
      }),
    )
    .filter((c) => c.before.retail !== c.after.retail || c.before.wholesale !== c.after.wholesale)
  if (!changes.length || changes.some((c) => !validPrices(c.after))) return null
  const all = new Map<string, RateChange>()
  for (const rate of [...store.edition.rates, ...changes.map((c) => c.after)])
    all.set(rate.code + "/" + rate.size, rate)
  return { rates: Array.from(all.values()), changes }
}
