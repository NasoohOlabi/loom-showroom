import { test } from "node:test"
import assert from "node:assert/strict"
import { DatabaseSync } from "node:sqlite"
import { agent, context } from "./agent.mjs"
test("WhatsApp MCP scopes live order state to the sender and deduplicates events", async () => {
  const db = new DatabaseSync(":memory:")
  db.exec(
    "CREATE TABLE purchases(id INTEGER PRIMARY KEY,hash TEXT,details TEXT);CREATE TABLE orders(hash TEXT,state TEXT)",
  )
  for (const [id, phone] of [
    [1, "٠٩١٢٣٤٥٦٧٨"],
    [2, "+963912345679"],
  ]) {
    db.prepare("INSERT INTO purchases VALUES(?,?,?)").run(
      id,
      String(id),
      JSON.stringify({ phone, name: "Secret", note: "private", total: 140, lines: [] }),
    )
    db.prepare("INSERT INTO orders VALUES(?,?)").run(String(id), "received")
  }
  const answer = agent(db, async (_, options) => {
    const { facts } = JSON.parse(JSON.parse(options.body).input)
    assert.deepEqual(facts.my_orders, [{ id: 1, state: "shipped", total: 140, lines: [] }])
    assert.ok(facts.catalog.length)
    return Response.json({
      output: [{ type: "message", content: [{ type: "output_text", text: "shipped" }] }],
    })
  })
  const phone = "963912345678"
  assert.deepEqual((await context(db, "963912345670", { products: [] })).my_orders, [])
  assert.equal((await context(db, phone, { products: [] })).my_orders[0].state, "received")
  db.exec("UPDATE orders SET state='shipped' WHERE hash='1'")
  const message = { phone, text: "order 2 please", id: "a" }
  assert.equal(await answer(message), "shipped")
  assert.equal(await answer(message), null)
  db.close()
})

import { orders } from "./orders.mjs"
import { Readable } from "node:stream"
test("checkout and admin updates use the same record as WhatsApp", async () => {
  const db = new DatabaseSync(":memory:")
  db.exec("CREATE TABLE orders(hash TEXT PRIMARY KEY,state TEXT)")
  agent(db)
  const handler = orders(db, { number: "963912345670", qr: "secret" })
  const prev = process.env.ADMIN_PASSWORD
  process.env.ADMIN_PASSWORD = "test-only"
  try {
    async function post(url, body, admin = false) {
      const data = Buffer.from(JSON.stringify(body))
      const req = Object.assign(Readable.from([data]), {
        url,
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-length": String(data.length),
          authorization: admin ? "Bearer test-only" : "",
        },
      })
      return handler(req, {
        writeHead(status) {
          this.status = status
          return this
        },
        end(value) {
          return [this.status, JSON.parse(value)]
        },
      })
    }
    const [status, receipt] = await post("/api/orders", {
      phone: "0912345678",
      name: "Test",
      note: "",
      city: "",
      items: [{ code: "F-01", size: "150", mode: "wholesale", count: 1 }],
    })
    assert.equal(status, 201)
    assert.equal(receipt.whatsapp, "963912345670")
    assert.equal(receipt.qr, undefined)
    assert.equal((await post("/api/admin/whatsapp", {}))[0], 401)
    assert.equal(
      (
        await post("/api/admin/orders", { id: receipt.id, previous: "received", state: "preparing" }, true)
      )[0],
      200,
    )
    const { my_orders } = await context(db, "963912345678", { products: [] })
    assert.equal(my_orders[0].id, receipt.id)
    assert.equal(my_orders[0].state, "preparing")
    assert.equal(my_orders[0].total, 7350)
  } finally {
    if (prev === undefined) delete process.env.ADMIN_PASSWORD
    else process.env.ADMIN_PASSWORD = prev
    db.close()
  }
})
