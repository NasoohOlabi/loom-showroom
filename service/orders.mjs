import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { updateOrder, states } from "./chat.mjs"
import { authorized, validSession } from "./inbox.mjs"

const hash = (value) => createHash("sha256").update(value).digest()
export function orders(db, whatsapp = {}, inbox) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS purchases(id INTEGER PRIMARY KEY, hash TEXT UNIQUE, created INTEGER, details TEXT)",
  )
  return async (req, res) => {
    const reply = (status, data = {}) =>
      res
        .writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" })
        .end(JSON.stringify(data))
    if (["/admin", "/admin/"].includes(req.url))
      return res
        .writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Frame-Options": "DENY",
        })
        .end(readFileSync(new URL("./admin.html", import.meta.url)))
    const admin = req.url === "/api/admin/orders" || req.url === "/api/admin/whatsapp"
    if (!process.env.ADMIN_PASSWORD) return reply(503)
    if (admin) {
      if (!authorized(req)) return reply(401)
      if (req.url === "/api/admin/whatsapp") return req.method === "GET" ? reply(200, whatsapp) : reply(405)
      if (req.method === "GET")
        return reply(
          200,
          db
            .prepare(
              "SELECT id,created,state,details FROM purchases JOIN orders USING(hash) ORDER BY id DESC",
            )
            .all()
            .map((row) => ({ ...row, details: JSON.parse(row.details) })),
        )
    }
    if (
      req.method !== "POST" ||
      req.headers["content-type"] !== "application/json" ||
      !(Number(req.headers["content-length"]) <= 32768)
    )
      return reply(400)
    let body
    try {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      body = JSON.parse(Buffer.concat(chunks).toString())
    } catch {
      return reply(400)
    }
    if (admin) {
      if (!Number.isSafeInteger(body?.id) || !states.includes(body.state) || !states.includes(body.previous))
        return reply(400)
      return reply(
        db
          .prepare("UPDATE orders SET state=? WHERE hash=(SELECT hash FROM purchases WHERE id=?) AND state=?")
          .run(body.state, body.id, body.previous).changes
          ? 200
          : 409,
      )
    }
    const { name, phone, city, note, items, session } = body ?? {}
    if (
      typeof name !== "string" ||
      (session !== undefined && !validSession(session)) ||
      !name.trim() ||
      name.length > 80 ||
      typeof phone !== "string" ||
      !/^\+?[0-9٠-٩]{7,15}$/.test(phone) ||
      typeof city !== "string" ||
      city.length > 60 ||
      typeof note !== "string" ||
      note.length > 360 ||
      !Array.isArray(items) ||
      !items.length ||
      items.length > 200
    )
      return reply(400)
    const { store } = JSON.parse(readFileSync(".cache/manifest.json", "utf8"))
    const lines = []
    for (const raw of items) {
      const { code, size, count, mode } = raw ?? {}
      const product = store.products.find((p) => p.code === code)
      const variant = product?.variants.find((v) => v.size === size)
      if (
        !variant ||
        !["wholesale", "retail"].includes(mode) ||
        !Number.isInteger(count) ||
        count < 1 ||
        count > 999
      )
        return reply(400)
      const units = count * (mode === "wholesale" ? product.pack : 1)
      lines.push({ code, size, count, mode, units, subtotal: units * variant[mode] })
    }
    db.exec("BEGIN IMMEDIATE")
    try {
      if (db.prepare("SELECT count(*) n FROM purchases WHERE created>?").get(Date.now() - 60000).n >= 60) {
        db.exec("ROLLBACK")
        return reply(429)
      }
      const code = updateOrder(db, "received")
      if (session && inbox) inbox.link(session, hash(code).toString("hex"))
      const { lastInsertRowid: id } = db
        .prepare("INSERT INTO purchases(hash,created,details) VALUES(?,?,?)")
        .run(
          hash(code).toString("hex"),
          Date.now(),
          JSON.stringify({
            name,
            phone,
            city,
            note,
            lines,
            total: lines.reduce((sum, line) => sum + line.subtotal, 0),
          }),
        )
      db.exec("COMMIT")
      return reply(201, { id, code, whatsapp: whatsapp.number })
    } catch (error) {
      db.exec("ROLLBACK")
      throw error
    }
  }
}
