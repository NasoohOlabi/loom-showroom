import { createServer } from "node:http"
import { existsSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { isIP } from "node:net"
import { chat, register } from "./chat.mjs"
import { orders } from "./orders.mjs"
import { plan } from "./planner.mjs"
import { demo } from "./demo.mjs"
import { authorized, inbox } from "./inbox.mjs"
import { whatsapp } from "./whatsapp.mjs"

const origin = "https://nawla.up.railway.app"
const customer = new Set(["/api/chat", "/api/orders", "/api/chat/history", "/api/chat/rate"])
const staff = new Set([
  "/api/admin/assistant",
  "/api/admin/orders",
  "/api/admin/whatsapp",
  "/api/admin/chats",
  "/api/admin/demo",
])
const assets = new Map([
  ["/desk.js", new URL("./desk.js", import.meta.url)],
  ["/admin.js", new URL("./admin.js", import.meta.url)],
  ["/wa.js", new URL("./wa.js", import.meta.url)],
  ["/dashboard.js", new URL("./dashboard.js", import.meta.url)],
  ["/admin.css", new URL("./admin.css", import.meta.url)],
  ["/admin-media.css", ".cache/admin-media.css"],
])
const releaseFile = new URL("./release.txt", import.meta.url)
const release = existsSync(releaseFile) ? readFileSync(releaseFile, "utf8").trim() : "local"

function client(req) {
  const ip =
    process.env.CHAT_PROXY === "1"
      ? req.headers["x-forwarded-for"]?.split(",").at(-1).trim()
      : req.socket.remoteAddress
  return isIP(ip) ? ip : "unknown"
}

// Coarse per-minute limits for public routes and failed logins.
function limiter() {
  const rates = new Map()
  let minute = 0
  return (key, max, record = true) => {
    const now = Math.floor(Date.now() / 60000)
    if (minute !== now) {
      minute = now
      rates.clear()
    }
    if (!rates.has(key) && rates.size >= 10000) return false
    const n = (rates.get(key) || 0) + 1
    if (record) rates.set(key, n)
    return n <= max
  }
}

export function createApp(db, { send = fetch, wa = {}, local } = {}) {
  const messages = inbox(db)
  // Use the dashboard's inventory snapshot even before its first admin visit.
  // Never send customer orders, supplier details or ledger entries to the model.
  const readStock = () =>
    demo(db, undefined, (_, data) => new Map(data.products.map((p) => [p.sku, p.stock])))
  const handler = chat(db, send, messages, local, readStock)
  const orderHandler = orders(db, wa, messages)
  const allow = limiter()
  return createServer({ requestTimeout: 15000, headersTimeout: 12000 }, async (req, res) => {
    const path = req.url
    res.setHeader("Cache-Control", "no-store")
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("X-Frame-Options", "DENY")
    res.setHeader("Referrer-Policy", "no-referrer")
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin")
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'self'; font-src data:; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    )
    const reply = (status, data = {}) =>
      res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data))
    try {
      if (path === "/health" && ["GET", "HEAD"].includes(req.method)) {
        return res.writeHead(200, { "Content-Type": "text/plain", "X-Nawla-Release": release }).end("ok")
      }
      if (path === "/admin" || path === "/admin/" || assets.has(path)) {
        if (req.method !== "GET") return reply(405)
        if (assets.has(path)) {
          const type = path.endsWith(".css") ? "text/css" : "text/javascript"
          const bytes = readFileSync(assets.get(path))
          return res.writeHead(200, { "Content-Type": type + "; charset=utf-8" }).end(bytes)
        }
        return await orderHandler(req, res)
      }
      const admin = staff.has(path)
      if (admin) {
        if (!process.env.ADMIN_PASSWORD) return reply(503)
        const key = "login:" + client(req)
        if (!allow(key, 12, false)) return reply(429)
        if (!authorized(req)) {
          allow(key, 12)
          return reply(401)
        }
        if (path === "/api/admin/chats" && req.method === "GET") return reply(200, messages.summaries())
        if (path === "/api/admin/whatsapp") {
          if (req.method === "GET") return reply(200, wa.snapshot?.() ?? wa)
        } else if (path === "/api/admin/demo") {
          if (req.method === "GET") return demo(db, undefined, reply)
        } else if (path !== "/api/admin/chats" && path !== "/api/admin/assistant")
          return await orderHandler(req, res)
      } else {
        const allowedOrigin = local ? "http://" + req.headers.host : origin
        if (
          !customer.has(path) ||
          req.headers.origin !== allowedOrigin ||
          (local && !/^localhost:\d+$|^127\.0\.0\.1:\d+$/.test(req.headers.host))
        )
          return reply(403)
        res.setHeader("Access-Control-Allow-Origin", allowedOrigin)
        res.setHeader("Vary", "Origin")
        if (req.method === "OPTIONS")
          return res
            .writeHead(204, {
              "Access-Control-Allow-Headers": "Content-Type",
              "Access-Control-Allow-Methods": "POST",
              "Access-Control-Max-Age": "600",
            })
            .end()
        // History polls and chat traffic have independent limits from checkout.
        if (!local && !allow(path + ":" + client(req), path === "/api/chat/history" ? 600 : 180)) {
          res.setHeader("Retry-After", String(60 - (Math.floor(Date.now() / 1000) % 60)))
          return reply(429)
        }
      }
      if (req.method !== "POST") return reply(405)
      if (req.headers["content-type"]?.split(";")[0] !== "application/json") return reply(415)
      if (path === "/api/orders") return await orderHandler(req, res)
      if (path === "/api/chat") return await handler(req, res)
      const length = Number(req.headers["content-length"])
      if (!Number.isSafeInteger(length) || length < 1 || length > 8192) return reply(413)
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      let body
      try {
        body = JSON.parse(Buffer.concat(chunks).toString())
      } catch {
        return reply(400)
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) return reply(400)
      if (path === "/api/admin/assistant") {
        if (!allow("planner:" + client(req), 30)) return reply(429)
        return await plan(body, send, reply)
      }
      if (path === "/api/admin/demo") return demo(db, body, reply)
      if (path === "/api/admin/whatsapp") return wa.staff ? await wa.staff(body, reply) : reply(503)
      if (admin) return messages.staff(body, reply)
      return messages.customer(path, body, reply)
    } catch {
      if (!res.headersSent) reply(500)
      else res.end()
    }
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = register()
  createApp(db, { wa: whatsapp(db) }).listen(Number(process.env.PORT || 8080), "0.0.0.0")
}
