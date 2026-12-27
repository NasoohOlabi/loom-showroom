import { createServer } from "node:http"
import { chat, register } from "./chat.mjs"
import { orders } from "./orders.mjs"
import { whatsapp } from "./whatsapp.mjs"
const db = register(),
  handler = chat(db),
  orderHandler = orders(db, whatsapp(db))
createServer({ requestTimeout: 15000 }, async (req, res) => {
  if (req.url === "/health") return res.writeHead(200).end("ok")
  if (["/admin", "/admin/", "/api/admin/orders", "/api/admin/whatsapp"].includes(req.url)) {
    try {
      return await orderHandler(req, res)
    } catch {
      return res.writeHead(500).end()
    }
  }
  if (
    !["/api/chat", "/api/orders"].includes(req.url) ||
    req.headers.origin !== "https://nawla.up.railway.app"
  )
    return res.writeHead(403).end()
  res.setHeader("Access-Control-Allow-Origin", "https://nawla.up.railway.app")
  if (req.method === "OPTIONS")
    return res
      .writeHead(204, {
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "POST",
      })
      .end()
  try {
    await (req.url === "/api/orders" ? orderHandler : handler)(req, res)
  } catch {
    if (!res.headersSent) res.writeHead(500).end()
  }
}).listen(Number(process.env.PORT || 8080), "0.0.0.0")
