import { readFileSync } from "node:fs"
import { states } from "./chat.mjs"

const kinds = { roll: "قماش", bed: "شراشف", table: "مفرش", set: "طقم منزلي" }
const names =
  "سلمى حسن|ليلى عمر|ريم علي|هند أحمد|سارة خالد|نور هلال|مريم عثمان|سمر محمود|رامي سمير|مازن محمد|عمر سامي|لينا عادل|جنى رائد".split(
    "|",
  )
function seed() {
  const { store } = JSON.parse(readFileSync(".cache/manifest.json", "utf8"))
  const products = store.products.flatMap((p) =>
    p.variants.map((v) => ({
      name: kinds[p.cut] + " · " + store.prints.find((t) => t.id === p.print).name.ar,
      photo: p.print + "-" + p.cut,
      sku: p.code + "/" + v.size,
      unit: p.cut === "roll" ? "متر" : "قطعة",
      price: v.retail,
      min: 8,
      stock: 0,
    })),
  )
  const data = { products, orders: [], moves: [], purchases: [] }
  const now = Date.now()
  const history = []
  const demand = new Map()
  for (let i = 0; i < 96; i++) {
    const j = (i * 7) % names.length
    const created = now - Math.floor((95 - i) * 7.4 + 4 * Math.sin(i)) * 3600000
    const state =
      i >= 89 ? "received" : i >= 83 ? "preparing" : i >= 77 ? "shipped" : i % 11 ? "delivered" : "cancelled"
    const lines = Array.from({ length: 1 + (i % 3) }, (_, k) => ({
      sku: products[(i * 13 + k * 5) % products.length].sku,
      qty: 1 + ((i * i + k) % 5),
    }))
    if (state !== "cancelled") for (const { sku, qty } of lines) demand.set(sku, (demand.get(sku) ?? 0) + qty)
    history.push({ name: names[j], city: ["دمشق", "حلب", "حمص", "اللاذقية"][j % 4], lines, created, state })
  }
  products.forEach((p, i) => {
    const remaining = i % 11 === 0 ? 0 : i % 5 === 0 ? 4 : 15 + ((i * 19) % 62)
    adjust(data, p, remaining + (demand.get(p.sku) ?? 0), "رصيد افتتاحي", now - 30 * 86400000)
  })
  for (const order of history) place(data, order, order.created, order.state)
  const suppliers = ["أنوال الشام", "قطن حلب", "دار النسيج"]
  for (const [i, p] of products
    .filter((p) => p.stock > 8)
    .slice(0, 4)
    .entries()) {
    const purchase = buy(
      data,
      p,
      { supplier: suppliers[i % 3], qty: 10 + i * 2, cost: Math.ceil(p.price * 0.65) },
      now - (9 - i) * 86400000,
    )
    receive(data, purchase, "received", now - (4 - i) * 60000)
  }
  for (const [i, p] of products
    .filter((p) => !p.stock)
    .slice(0, 4)
    .entries()) {
    const purchase = buy(
      data,
      p,
      { supplier: suppliers[i % 3], qty: 25 + i * 5, cost: Math.ceil(p.price * 0.65) },
      now - (4 - i) * 86400000,
    )
    if (!i) receive(data, purchase, "cancelled", now - 86400000)
  }
  return data
}
function check(ok) {
  if (!ok) throw new RangeError()
}
const valid = (s) => typeof s === "string" && s.trim() && s.length <= 70
const amount = (n) => Number.isSafeInteger(n) && n > 0 && n <= 1000000
function adjust(data, p, delta, reason, created = Date.now()) {
  check(p && p.stock + delta >= 0 && p.stock + delta <= 1000000)
  if (!delta) return
  p.stock += delta
  data.moves.unshift({ sku: p.sku, delta, reason, created, balance: p.stock })
}
function place(data, b, created = Date.now(), state = "received") {
  check(valid(b.name) && valid(b.city) && Array.isArray(b.lines) && b.lines.length && b.lines.length <= 40)
  const id = 1001 + data.orders.length
  const lines = b.lines.map((l) => {
    const p = data.products.find((p) => p.sku === l?.sku)
    check(p && amount(l.qty))
    if (state !== "cancelled") adjust(data, p, -l.qty, "طلب #" + id, created)
    return { sku: p.sku, name: p.name, unit: p.unit, qty: l.qty, price: p.price }
  })
  data.orders.unshift({
    id,
    created,
    state,
    paid: state === "delivered",
    name: b.name.trim(),
    city: b.city.trim(),
    lines,
    total: lines.reduce((s, l) => s + l.qty * l.price, 0),
  })
}
function buy(data, product, { supplier, qty, cost }, created = Date.now()) {
  check(product && valid(supplier) && amount(qty) && amount(cost))
  const purchase = {
    id: 501 + data.purchases.length,
    created,
    supplier: supplier.trim(),
    sku: product.sku,
    qty,
    cost,
    state: "pending",
  }
  data.purchases.unshift(purchase)
  return purchase
}
function receive(data, purchase, state, now = Date.now()) {
  check(purchase?.state === "pending" && ["received", "cancelled"].includes(state))
  if (state === "received") {
    const p = data.products.find((p) => p.sku === purchase.sku)
    adjust(data, p, purchase.qty, "توريد #" + purchase.id + " · " + purchase.supplier, now)
  }
  purchase.state = state
  purchase.closed = now
}
export function demo(db, b, reply) {
  db.exec("CREATE TABLE IF NOT EXISTS demo_shop(id INTEGER PRIMARY KEY, rev INTEGER, data TEXT)")
  const read = () => db.prepare("SELECT rev,data FROM demo_shop WHERE id=1").get()
  let row = read()
  if (!row) {
    db.prepare("INSERT OR IGNORE INTO demo_shop VALUES(1,1,?)").run(JSON.stringify(seed()))
    row = read()
  }
  // Mutate a private snapshot. A failed line or stale revision discards the whole change.
  let data = JSON.parse(row.data)
  if (b !== undefined) {
    if (b?.rev !== row.rev) return reply(409)
    const p = data.products.find((p) => p.sku === b.sku)
    try {
      switch (b.action) {
        case "reset":
          data = seed()
          break
        case "order":
          place(data, b)
          break
        case "buy":
          buy(data, p, b)
          break
        case "receive":
          receive(
            data,
            data.purchases.find((p) => p.id === b.id),
            b.state,
          )
          break
        case "state": {
          const o = data.orders.find((o) => o.id === b.id)
          check(o && states.includes(b.state) && (b.paid === undefined || typeof b.paid === "boolean"))
          if ((o.state === "cancelled") !== (b.state === "cancelled"))
            for (const l of o.lines)
              adjust(
                data,
                data.products.find((p) => p.sku === l.sku),
                b.state === "cancelled" ? l.qty : -l.qty,
                (b.state === "cancelled" ? "إلغاء #" : "إعادة #") + o.id,
              )
          o.paid = b.state === "cancelled" ? false : (b.paid ?? o.paid)
          o.state = b.state
          break
        }
        case "stock":
          check(Number.isSafeInteger(b.delta) && valid(b.reason) && amount(Math.abs(b.delta)))
          adjust(data, p, b.delta, b.reason.trim())
          break
        case "product": {
          check(
            valid(b.sku) &&
              valid(b.name) &&
              amount(b.price) &&
              (b.min === 0 || amount(b.min)) &&
              ["متر", "قطعة"].includes(b.unit),
          )
          const fields = { name: b.name.trim(), price: b.price, min: b.min }
          if (b.edit) {
            check(p && b.unit === p.unit)
            Object.assign(p, fields)
          } else {
            check(!p && b.sku.trim() === b.sku && (b.stock === 0 || amount(b.stock)))
            const item = { ...fields, sku: b.sku, unit: b.unit, stock: 0 }
            data.products.unshift(item)
            adjust(data, item, b.stock, "رصيد افتتاحي")
          }
          break
        }
        default:
          return reply(400)
      }
    } catch (e) {
      if (e instanceof RangeError) return reply(422)
      throw e
    }
    if (
      !db
        .prepare("UPDATE demo_shop SET rev=rev+1,data=? WHERE id=1 AND rev=?")
        .run(JSON.stringify(data), row.rev).changes
    )
      return reply(409)
    row.rev++
  }
  return reply(200, { ...data, rev: row.rev })
}
