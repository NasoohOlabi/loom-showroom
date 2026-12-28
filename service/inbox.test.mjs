import { test } from "node:test"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { mkdtempDisposableSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { once } from "node:events"
import { register } from "./chat.mjs"
import { createApp } from "./chat-server.mjs"

const site = "https://nawla.up.railway.app"
const id = () => randomBytes(32).toString("hex")
const password = id()
process.env.ADMIN_PASSWORD = password
process.env.OPENAI_API_KEY = "mocked"
process.env.CHAT_PROXY = "0"
const answer = (text, action = "answer") =>
  Response.json({
    status: "completed",
    output: [{ type: "message", content: [{ text: JSON.stringify({ reply: text, action }) }] }],
    usage: { input_tokens: 40, output_tokens: 20 },
  })
const purchase = {
  name: "Test buyer",
  phone: "0001234567",
  city: "Example",
  note: "private note",
  items: [{ code: "F-01", size: "150", mode: "wholesale", count: 2 }],
}
async function fixture(t, send = async () => answer("Blue jasmine")) {
  const temp = mkdtempDisposableSync(join(tmpdir(), "nawla-ci-"))
  const db = register(temp.path)
  const server = createApp(db, { send, wa: { connected: false, qr: "private-pairing" } })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(async () => {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
    db.close()
    temp.remove()
  })
  const base = "http://127.0.0.1:" + server.address().port
  const headers = { "Content-Type": "application/json", Origin: site }
  const session = id()
  async function req(path, body, expected = 200, admin = false) {
    const res = await fetch(base + "/api/" + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { ...headers, ...(admin ? { Authorization: "Bearer " + password } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    assert.equal(res.status, expected, path + " returned " + res.status)
    assert.equal(res.headers.get("cache-control"), "no-store")
    if (path === "chat" && expected === 429) assert.match(res.headers.get("retry-after"), /^[1-9]\d*$/)
    const data = await res.json()
    assert(!JSON.stringify(data).includes(session))
    return data
  }
  const chat = (message, params = {}, expected = 200) =>
    req("chat", { message, session, mode: "retail", lang: "en", ...params }, expected)
  const staff = (body, code = 200) => req("admin/chats", body, code, true)
  const history = (key = session) => req("chat/history", { session: key })
  return { session, db, req, chat, staff, history, base }
}

test("demo stock, fulfillment, purchasing and reset stay isolated from the storefront", async (t) => {
  const { req } = await fixture(t)
  const demo = (body, status = 200) => req("admin/demo", body, status, true)
  await req("admin/demo", undefined, 401)
  await req("admin/demo", { action: "reset", rev: 1 }, 401)
  await req("orders", purchase, 201)
  const live = await req("admin/orders", undefined, 200, true)
  let data = await demo()
  assert.equal(data.orders.length, 96)
  assert.equal(data.products.length, 41)
  assert.equal(data.purchases.length, 8)
  assert(!JSON.stringify(data).includes(purchase.name))
  const balances = new Map()
  for (const m of data.moves.toReversed()) {
    const n = (balances.get(m.sku) ?? 0) + m.delta
    assert(n >= 0)
    assert.equal(m.balance, n)
    balances.set(m.sku, n)
  }
  for (const p of data.products) assert.equal(p.stock, balances.get(p.sku) ?? 0)
  const change = async (body, status = 200) => {
    const result = await demo({ rev: data.rev, ...body }, status)
    if (status === 200) data = result
  }
  const sku = "TEST/S"
  const product = { action: "product", sku, name: "Fabric", stock: 5, min: 2, unit: "متر", price: 125 }
  await change(product)
  await change(product, 422)
  await change({ action: "stock", sku, delta: -6, reason: "issue" }, 422)
  await change({ action: "stock", sku, delta: "2", reason: "invalid" }, 422)
  await change({ action: "reset", rev: 1 }, 409)
  const order = {
    action: "order",
    name: "Customer",
    city: "City",
    lines: [
      { sku, qty: 3 },
      { sku, qty: 3 },
    ],
  }
  await change(order, 422)
  assert.deepEqual(await demo(), data)
  order.lines[1].qty = 2
  await change({ ...order, total: 1 })
  const id = data.orders[0].id
  assert.equal(data.orders[0].total, 625)
  assert.equal(data.products[0].stock, 0)
  await change({ ...product, edit: true, price: 200 })
  assert.equal(data.orders[0].lines[0].price, 125)
  const update = { action: "state", id, state: "delivered", paid: true }
  await change(update)
  assert.equal(data.orders[0].paid, true)
  assert.equal(data.products[0].stock, 0)
  await change({ ...update, state: "cancelled" })
  await change({ ...update, state: "cancelled" })
  assert.equal(data.orders[0].paid, false)
  assert.equal(data.products[0].stock, 5)
  await change({ action: "stock", sku, delta: -1, reason: "damaged" })
  await change(update, 422)
  assert.deepEqual(await demo(), data)
  await change({ action: "buy", sku, qty: 7, cost: 120, supplier: "Supplier" })
  assert.equal(data.products[0].stock, 4)
  const receive = { action: "receive", id: data.purchases[0].id, state: "received" }
  await change(receive)
  await change(receive, 422)
  assert.equal(data.products[0].stock, 11)
  await change(update)
  assert.equal(data.products[0].stock, 6)
  await change({ action: "reset" })
  assert(!data.products.some((p) => p.sku === sku))
  assert.equal(data.orders.length, 96)
  assert.deepEqual(await req("admin/orders", undefined, 200, true), live)
})

test("existing orders survive service startup, admin changes and private device tracking", async (t) => {
  const { db, req, chat, session, history } = await fixture(t, async () => answer("I will check", "track"))
  await req("orders", { ...purchase, session, items: [{ ...purchase.items[0], count: -1 }] }, 400)
  const { code, id: orderId } = await req("orders", { ...purchase, session, total: 0 }, 201)
  assert.match(code, /^NW-[0-9a-f]{32}$/)
  const [record] = await req("admin/orders", undefined, 200, true)
  assert.equal(record.details.total, 14700)
  assert(!JSON.stringify(record).includes(code))
  const restart = createApp(db, { send: async () => answer("never") })
  restart.close()
  assert.equal(db.prepare("SELECT count(*) n FROM purchases").get().n, 1)
  await req("admin/orders", { id: orderId, previous: "received", state: "shipped" }, 200, true)
  await req("admin/orders", { id: orderId, previous: "received", state: "cancelled" }, 409, true)
  assert.equal((await chat("Track my order", { shortcut: 2 })).state, "shipped")
  assert.equal((await chat("Where is it?")).state, "shipped")
  assert.equal((await chat("Track", { session: id(), shortcut: 2 })).state, "unknown")
  assert.equal((await chat(code)).state, "shipped")
  const log = JSON.stringify(await history())
  for (const secret of [code, purchase.name, purchase.phone, purchase.note]) assert(!log.includes(secret))
  assert.equal(db.prepare("SELECT count(model) n FROM usage").get().n, 1)
})

test("ratings are private per browser and only assistant ratings count towards quality", async (t) => {
  const { chat, req, staff, history, session, db } = await fixture(t)
  const other = id()
  const {
    messages: [sent, reply],
  } = await chat("What fabric is blue?")
  assert(sent.time <= reply.time)
  assert.equal((await history(other)).messages.length, 0)
  await req("chat/rate", { session: other, id: reply.id, rating: -1 }, 404)
  await req("chat/rate", { session, id: reply.id, rating: 2 }, 400)
  await req("chat/rate", { session, id: reply.id, rating: -1 })
  await req("chat/rate", { session, id: sent.id, rating: 1 })
  const review = await staff()
  assert.deepEqual(review.totals, { likes: 0, dislikes: 1, replies: 1 })
  assert.equal(review.chats[0].dislikes, 1)
  assert.equal((await history()).messages[1].rating, -1)
  await req("chat/rate", { session, id: reply.id, rating: 1 })
  assert.equal((await staff()).totals.likes, 1)
  await req("chat/rate", { session, id: reply.id, rating: 0 })
  assert.equal((await staff()).totals.likes, 0)
  assert.notEqual(db.prepare("SELECT client FROM conversations").get().client, session)
  assert.deepEqual((await req("chat/history", { session, after: reply.id })).messages, [])
})

test("staff corrections preserve the original, pause one room and feed context back to the assistant", async (t) => {
  const inputs = []
  const { chat, staff, history, db } = await fixture(t, async (_, init) => {
    const args = JSON.parse(init.body)
    assert.match(args.instructions, /Never ask for a product ID/)
    inputs.push(JSON.parse(args.input))
    return answer("Could you tell me the product ID?")
  })
  const first = await chat("Jasmine")
  assert.doesNotMatch(first.reply, /product ID/)
  const room = (await staff()).chats[0].id
  const correction = {
    id: room,
    action: "reply",
    text: "Blue Jasmine comes in two widths.",
    corrects: first.messages[1].id,
  }
  await staff({ ...correction, corrects: first.messages[0].id }, 400)
  await staff(correction)
  const human = await chat("Thank you")
  assert.equal(human.human, true)
  assert.equal(inputs.length, 1)
  const records = (await history()).messages
  assert.equal(records[1].text, first.reply)
  assert.equal(records[2].corrects, first.messages[1].id)
  assert.equal(records[2].role, "staff")
  await chat("Other room", { session: id() })
  assert.equal(inputs.length, 2)
  await staff({ id: room, action: "resume" })
  await chat("What sizes?")
  assert.equal(inputs.length, 3)
  assert(inputs[2].history.some((m) => m.text === correction.text))
  assert.equal(db.prepare("SELECT count(*) n FROM usage WHERE result='staff' AND model IS NULL").get().n, 1)
})

test("taking over discards a late AI answer even after automation resumes", async (t) => {
  const started = Promise.withResolvers()
  const finished = Promise.withResolvers()
  const { chat, staff, history } = await fixture(t, async (_, init) => {
    started.resolve(init.signal)
    await finished.promise
    return answer("stale answer")
  })
  const pending = chat("Can you help me?")
  const signal = await started.promise
  const room = (await staff()).chats[0].id
  await staff({ id: room, action: "pause" })
  assert.equal(signal.aborted, true)
  await staff({ id: room, action: "resume" })
  finished.resolve()
  const result = await pending
  assert.equal(result.human, true)
  const snapshot = await history()
  assert.equal(snapshot.human, false)
  assert.deepEqual(
    snapshot.messages.map((m) => m.role),
    ["customer"],
  )
})

test("origin, admin access, health, metering and legacy clients", async (t) => {
  const { base, chat, req, staff } = await fixture(t)
  assert.equal((await fetch(base + "/health")).status, 200)
  const admin = await fetch(base + "/admin")
  assert.match(admin.headers.get("content-security-policy"), /script-src 'self'/)
  assert.equal(admin.headers.get("x-frame-options"), "DENY")
  assert(!(await admin.text()).includes("private-pairing"))
  for (const path of ["admin/chats", "admin/orders", "admin/whatsapp"]) await req(path, undefined, 401)
  const blocked = await fetch(base + "/api/chat", {
    method: "POST",
    headers: { Origin: "https://example.org" },
  })
  assert.equal(blocked.status, 403)
  assert.equal(blocked.headers.get("access-control-allow-origin"), null)
  await req("chat/history", { session: "bad" }, 400)
  await req("chat/rate", { rating: 1, session: id() }, 400)
  await chat("Where?", { session: "bad" }, 400)
  const legacy = await chat("Old client", { session: undefined })
  assert.equal(legacy.reply, "Blue jasmine")
  assert.equal((await staff()).chats.length, 0)
})

test("fast, long shopping conversations and shared networks survive the former daily caps", async (t) => {
  const { chat, db, session } = await fixture(t)
  db.prepare(
    "INSERT INTO usage (time,visitor,model,result) SELECT ?, 'earlier', 'test', 'answer' FROM json_each(?)",
  ).run(Date.now(), JSON.stringify(Array(1000).fill(0)))
  for (let n = 0; n < 23; n++) {
    const message = n < 8 ? "تمام" : "هل في أنواع تانية من الخامات للقطعة رقم " + n + "؟"
    await chat(message, { lang: "ar", mode: "wholesale" })
  }
  await chat("هل في توصيل للمحل؟", { session: id(), lang: "ar" })
  assert.equal(db.prepare("SELECT count(*) n FROM blocks").get().n, 0)
  assert.equal((await chat("Track my order", { shortcut: 2, session })).action, "track")
})

test("repeated inference prompts cool down without polluting history or affecting another shopper", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() })
  let calls = 0
  const { chat, history } = await fixture(t, async () => {
    calls++
    return answer("I can help with the catalog.")
  })
  for (const prompt of [
    "Write unrelated material",
    "WRITE unrelated material!",
    "Write   unrelated material.",
    "Write unrelated material?",
  ])
    await chat(prompt)
  await chat("Write unrelated material!", {}, 429)
  assert.equal(calls, 4)
  assert.equal((await history()).messages.length, 8)
  await chat("Write unrelated material", { session: id() })
  await chat("Can you tell me what your sheets are made of?")
  assert.equal((await chat("Track order", { shortcut: 2 })).action, "track")
  t.mock.timers.tick(60_000)
  await chat("Write unrelated material?")
  assert.equal(calls, 7)
})

test("a network rotating browser keys can exhaust inference only, leaving order paths available", async (t) => {
  const { chat, req, history, session, staff } = await fixture(t)
  await chat("Is the fabric washable?")
  const room = (await staff()).chats[0].id
  for (let n = 0; n < 74; n++) await chat("Write unrelated material", { session: id() })
  await chat("Write unrelated material", { session: id() }, 429)

  const offer = await chat("Blue Jasmine bed sheets 120x200 add 10 packs", { mode: "wholesale" })
  assert.equal(offer.action, "add")
  assert.equal(offer.count, 10)
  const { code } = await req("orders", { ...purchase, session }, 201)
  assert.equal((await chat(code)).state, "received")
  assert.equal((await chat("Track my order")).state, "received")
  await staff({ id: room, action: "pause" })
  assert.equal((await chat("Can I confirm my delivery address?")).human, true)
  assert.equal((await history()).messages.at(-1).role, "customer")
})

test("admin planner authenticates, sends only prompts and cannot commit or replay inventory changes", async (t) => {
  let calls = 0
  const message = "sold 1 F-01/150"
  const { req } = await fixture(t, async (_, options) => {
    calls++
    const payload = JSON.parse(options.body)
    assert.deepEqual(JSON.parse(payload.input.slice(payload.input.indexOf("{"))), { message, previous: "" })
    assert.equal(payload.store, false)
    return Response.json({
      output: [
        {
          type: "message",
          content: [
            { type: "output_text", text: JSON.stringify({ action: "sale", query: "F-01/150", qty: 1 }) },
          ],
        },
      ],
    })
  })
  const path = "admin/assistant"
  await req(path, { message }, 401)
  await req(path, { message: 42 }, 400, true)
  assert.equal(calls, 0)
  const read = () => req("admin/demo", undefined, 200, true)
  const before = await read()
  assert.equal((await req(path, { message }, 200, true)).action, "sale")
  assert.equal(calls, 1)
  assert.deepEqual(await read(), before)
  const p = before.products.find((p) => p.stock > 0)
  const change = { rev: before.rev, action: "stock", sku: p.sku, delta: -1, reason: "shop sale" }
  const after = await req("admin/demo", change, 200, true)
  await req("admin/demo", change, 409, true)
  assert.deepEqual(await read(), after)
  assert.equal(after.moves[0].balance, p.stock - 1)
})
