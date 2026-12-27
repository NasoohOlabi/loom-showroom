import { spawn } from "node:child_process"
import { createInterface } from "node:readline"
import { join } from "node:path"
import { agent } from "./agent.mjs"

export function whatsapp(db) {
  const answer = agent(db)
  const status = { connected: false }
  let worker
  function start() {
    if (worker || !process.env.CHAT_DIR) return
    worker = spawn("nawla-whatsapp", [], {
      env: { PATH: process.env.PATH, WA_DB: join(process.env.CHAT_DIR, "nawla-wa.sqlite") },
      stdio: ["pipe", "pipe", "inherit"],
    })
    const child = worker
    child.on("error", () => console.error("WhatsApp worker unavailable"))
    child.stdin.on("error", () => child.kill())
    child.on("close", () => {
      worker = null
      status.connected = false
      delete status.number
      delete status.qr
      setTimeout(start, 15000).unref()
    })
    createInterface({ input: child.stdout }).on("line", async (line) => {
      let event
      try {
        event = JSON.parse(line)
      } catch {
        return
      }
      if (event.qr || typeof event.connected === "boolean") {
        status.connected = !!event.connected
        status.number = status.connected && /^[1-9]\d{6,14}$/.test(event.number) ? event.number : undefined
        status.qr = event.qr ? Buffer.from(event.qr).toString("base64") : undefined
        return
      }
      if (!event.id) return
      let reply = null
      try {
        if (status.number) reply = await answer(event)
      } catch {
        console.error("WhatsApp agent unavailable")
      }
      child.stdin.write(JSON.stringify(reply) + "\n")
    })
  }
  if (process.env.WA_ENABLED === "1") start()
  return status
}
