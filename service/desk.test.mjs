import test from "node:test"
import assert from "node:assert/strict"
import { breakdown, shortages, movement } from "./desk.js"
import { fallback } from "./planner.mjs"

test("Arabic and English commands retain sizes and distinguish absolute counts", () => {
  assert.deepEqual(fallback("بعت ٢ F-01/150"), { action: "sale", qty: 2, query: "f-01/150" })
  assert.equal(fallback("count 0 QA/XL").action, "count")
  assert.deepEqual(fallback("طلبات الموقع آخر يومين حسب المدينة"), {
    action: "report",
    days: 2,
    source: "web",
    group: "city",
  })
  assert.equal(fallback("what is an out of stock order").action, "teach")
  assert.equal(fallback("reset everything").action, "help")
})
test("stock proposals reject overdraw, fractional, zero sales and unknown operations", () => {
  const p = { sku: "Q", stock: 4 }
  for (const n of [0, -1, 5, 1.5, NaN]) assert.equal(movement(p, "sale", n), undefined)
  assert.equal(movement(p, "reset", 1), undefined)
  assert.equal(movement(p, "sale", 4).delta, -4)
  assert.equal(movement(p, "count", 0).delta, -4)
  assert.equal(movement(p, "restock", 2).delta, 2)
  assert.equal(p.stock, 4)
})
test("rolling window includes boundary, excludes future and cancelled value, counts repeated variants once", () => {
  const now = Date.now(),
    start = now - 2 * 86400000
  const order = {
    created: start,
    state: "received",
    total: 30,
    paid: true,
    lines: [
      { sku: "X", qty: 1, price: 10 },
      { sku: "X", qty: 2, price: 10 },
    ],
  }
  const orders = [
    order,
    { ...order, state: "cancelled" },
    { ...order, created: start - 1 },
    { ...order, created: now + 1 },
  ]
  const r = breakdown(orders, 2, "", "product", now)
  assert.equal(r.rows.length, 2)
  assert.deepEqual(r.groups.get("X"), { count: 2, value: 30 })
  assert.equal(r.paid, 30)
  assert.equal(r.total, 30)
  assert.equal(breakdown(orders, 2, "cancelled", "state", now).total, 0)
})
test("compare combined open web demand by units, preserve missing balances and ignore closed orders", () => {
  const orders = ["received", "preparing", "shipped", "delivered", "cancelled"].map((state, id) => ({
    state,
    id,
    details: { lines: [{ code: "Q", size: "XL", units: 6, count: 1 }] },
  }))
  assert.equal(shortages(orders, [])[0].stock, undefined)
  assert.deepEqual(shortages(orders, [{ sku: "Q/XL", stock: 11 }]), [
    { sku: "Q/XL", stock: 11, units: 12, ids: new Set([0, 1]) },
  ])
  assert.deepEqual(shortages(orders, [{ sku: "Q/XL", stock: 12 }]), [])
})
