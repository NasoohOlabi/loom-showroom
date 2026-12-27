import { cutOrder, cuts, itemName, type Cut, type Design, type Locale, type Product } from "./catalog"
import type { Store } from "./edition"
import type { Images } from "./media"

export type Page =
  | { kind: "home" | "order" | "guide" | "saved" | "missing" }
  | { kind: "catalog"; filter: Cut | "all" }
  | { kind: "print" | "campaign"; design: Design }
  | { kind: "product"; product: Product; design: Design }

export type Context = {
  store: Store
  language: Locale
  images: Images
  page: Page
  /** In the meeting copy, hash paths use the same page table as real links. */
  meeting: boolean
  priceList?: boolean
}

export const sections: Record<Cut, string> = {
  roll: "fabric",
  bed: "bedding",
  table: "table-linen",
  set: "homewear",
}
export const productPath = (p: Product) => "products/" + p.code.toLowerCase()
export const printPath = (d: Design) => "prints/" + d.id
export const campaignPath = (d: Design) => "c/" + d.id

export function routes(store: Store) {
  const links = new Map<string, Page>()
  const start = store.edition.entrance
  if (start !== "home") links.set("showroom", { kind: "home" })
  links.set("", start === "prints" ? { kind: "print", design: store.lead } : { kind: start })
  links.set("catalog", { kind: "catalog", filter: "all" })
  for (const cut of cutOrder) {
    if (store.products.some((p) => p.cut === cut)) links.set(sections[cut], { kind: "catalog", filter: cut })
  }
  links.set("prints", { kind: "print", design: store.lead })
  links.set("order", { kind: "order" })
  links.set("guide", { kind: "guide" })
  links.set("saved", { kind: "saved" })
  for (const design of store.prints) {
    links.set(printPath(design), { kind: "print", design })
    links.set(campaignPath(design), { kind: "campaign", design })
    for (const product of design.items) links.set(productPath(product), { kind: "product", product, design })
  }
  return links
}

export const pathFor = (language: Locale, route: string) =>
  (language === "ar" ? "/" : "/en/") + (route ? route + "/" : "")
export function href(c: Context, route: string, language = c.language) {
  return (c.meeting ? "#!" : "") + pathFor(language, route)
}
export function local(c: Context) {
  return (ar: string, en: string) => (c.language === "ar" ? ar : en)
}
export function currentPath(page: Page) {
  switch (page.kind) {
    case "product":
      return productPath(page.product)
    case "print":
      return printPath(page.design)
    case "campaign":
      return campaignPath(page.design)
    case "catalog":
      return page.filter === "all" ? "catalog" : sections[page.filter]
    case "guide":
    case "saved":
    case "order":
      return page.kind
    case "home":
    case "missing":
      return ""
  }
}
export function titleFor(c: Context) {
  const { page, language: l } = c
  const t = local(c)
  switch (page.kind) {
    case "product":
      return itemName(page.product, page.design, l)
    case "print":
      return t("دليل النقشات", "Print room") + " · " + page.design.name[l]
    case "campaign":
      return t("تشكيلة ", "Collection · ") + page.design.name[l]
    case "catalog":
      return page.filter === "all" ? t("كل المنتجات", "All products") : cuts[page.filter].nav[l]
    case "home":
      return t("أقمشة ومفروشات بالجملة والمفرّق", "Fabric & home textiles, wholesale and retail")
    case "order":
      return t("طلب سريع", "Quick order")
    case "saved":
      return t("المفضّلة", "Favourites")
    case "guide":
      return t("دليل الشراء", "Buying guide")
    case "missing":
      return t("الصفحة غير موجودة", "Page not found")
  }
}
