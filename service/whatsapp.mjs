import { spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import { createInterface } from "node:readline"
import { join } from "node:path"
import { agent } from "./agent.mjs"

const number = /^[1-9]\d{6,14}$/
const redact = (text) => text.replace(/NW-[a-f0-9]{32}/gi, "[private]")

// Only inbound direct messages establish a destination. Browser requests reference a session ID.
export function sessions(db, status, answer, send) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS wa_accounts(number TEXT PRIMARY KEY, automatic INTEGER NOT NULL DEFAULT 1, revision INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS wa_threads(id INTEGER PRIMARY KEY, account TEXT NOT NULL, phone TEXT NOT NULL, chat TEXT NOT NULL,
      human INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL DEFAULT 0, UNIQUE(account,phone));
    CREATE TABLE IF NOT EXISTS wa_messages(id INTEGER PRIMARY KEY, thread INTEGER NOT NULL REFERENCES wa_threads(id),
      role TEXT NOT NULL, text TEXT NOT NULL, time INTEGER NOT NULL, event TEXT, UNIQUE(thread,event));
    CREATE INDEX IF NOT EXISTS wa_history ON wa_messages(thread,id);
  `)
  const thinking = new Map(),
    sending = new Set()
  const account = () => {
    if (!status.number) return
    db.prepare("INSERT OR IGNORE INTO wa_accounts(number) VALUES(?)").run(status.number)
    return db.prepare("SELECT * FROM wa_accounts WHERE number=?").get(status.number)
  }
  const lookup = (id) =>
    db.prepare("SELECT * FROM wa_threads WHERE id=? AND account=?").get(id, status.number ?? "")
  function record(id, role, text, event = null) {
    return db
      .prepare("INSERT OR IGNORE INTO wa_messages(thread,role,text,time,event) VALUES(?,?,?,?,?)")
      .run(id, role, redact(text), Date.now(), event).changes
  }
  function change(id, human) {
    db.prepare("UPDATE wa_threads SET human=?,revision=revision+1 WHERE id=?").run(Number(human), id)
    thinking.delete(id)
  }
  async function deliver(row, role, text) {
    sending.add(row.id)
    try {
      if (!(await send(row.account, row.chat, text))) return false
      record(row.id, role, text)
      return true
    } finally {
      sending.delete(row.id)
    }
  }
  async function incoming(event) {
    const { id, phone, chat, text } = event
    const store = account()
    if (!store || !number.test(phone) || !id || !chat || typeof text !== "string" || !text.trim()) return
    db.prepare("INSERT OR IGNORE INTO wa_threads(account,phone,chat) VALUES(?,?,?)").run(
      store.number,
      phone,
      chat,
    )
    const row = db.prepare("SELECT * FROM wa_threads WHERE account=? AND phone=?").get(store.number, phone)
    if (!record(row.id, "customer", text.slice(0, 4000), id)) return
    db.prepare("UPDATE wa_threads SET chat=?,revision=revision+1 WHERE id=?").run(chat, row.id)
    if (row.human || !store.automatic || sending.has(row.id)) return
    const rev = row.revision + 1
    thinking.set(row.id, rev)
    try {
      const reply = await answer(event)
      const latest = lookup(row.id)
      if (
        reply &&
        latest?.revision === rev &&
        account()?.revision === store.revision &&
        thinking.get(row.id) === rev
      )
        await deliver(latest, "assistant", reply)
    } finally {
      if (thinking.get(row.id) === rev) thinking.delete(row.id)
    }
  }
  function snapshot(id) {
    const store = account()
    const result = {
      enabled: !!status.enabled,
      connected: !!store,
      number: status.number,
      qr: status.qr,
      automatic: !!store?.automatic,
      revision: store?.revision,
      chats: [],
    }
    if (!store) return result
    result.chats = db
      .prepare(
        `SELECT t.id,t.phone,t.human,t.revision,m.role,substr(m.text,1,120) AS last,m.time
      FROM wa_threads t JOIN wa_messages m ON m.id=(SELECT max(id) FROM wa_messages WHERE thread=t.id)
      WHERE t.account=? ORDER BY m.id DESC`,
      )
      .all(store.number)
      .map((row) => ({ ...row, thinking: thinking.has(row.id), sending: sending.has(row.id) }))
    if (id && lookup(id)) {
      result.selected = id
      result.messages = db
        .prepare("SELECT id,role,text,time FROM wa_messages WHERE thread=? ORDER BY id DESC LIMIT 100")
        .all(id)
        .reverse()
    }
    return result
  }
  async function staff(body, reply) {
    const { action, id, revision, text } = body
    if (id !== undefined && !Number.isSafeInteger(id)) return reply(400)
    if (action === "view") return reply(200, snapshot(id))
    const store = account()
    if (!store || body.account !== store.number) return reply(409)
    if (action === "automation") {
      if (typeof body.automatic !== "boolean") return reply(400)
      if (revision !== store.revision) return reply(409)
      db.prepare("UPDATE wa_accounts SET automatic=?, revision=revision+1 WHERE number=?").run(
        Number(body.automatic),
        store.number,
      )
      thinking.clear()
    } else {
      const row = id && lookup(id)
      if (!row || row.revision !== revision || sending.has(id)) return reply(409)
      if (action === "pause" || action === "resume") change(id, action === "pause")
      else if (action === "reply") {
        if (typeof text !== "string" || !text.trim() || text.length > 1000) return reply(400)
        change(id, true)
        if (!(await deliver(row, "staff", text.trim()))) return reply(502)
      } else return reply(400)
    }
    return reply(200, snapshot(id))
  }
  return { incoming, staff, snapshot, disconnect: () => thinking.clear() }
}

export function whatsapp(db) {
  const status = { connected: false, enabled: process.env.WA_ENABLED === "1" && !!process.env.CHAT_DIR }
  const pending = new Map()
  let worker
  function send(account, chat, text) {
    if (!worker?.stdin.writable || status.number !== account) return false
    const child = worker,
      token = randomUUID()
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pending.get(token)?.(false)
        child.kill()
      }, 16000)
      pending.set(token, (ok) => {
        clearTimeout(timer)
        pending.delete(token)
        resolve(ok)
      })
      child.stdin.write(JSON.stringify({ token, account, chat, text }) + "\n", (err) => {
        if (err) pending.get(token)?.(false)
      })
    })
  }
  const inbox = sessions(db, status, agent(db), send)
  function offline() {
    inbox.disconnect()
    status.connected = false
    delete status.number
    delete status.qr
    for (const done of pending.values()) done(false)
  }
  function start() {
    if (worker || !status.enabled) return
    worker = spawn("nawla-whatsapp", [], {
      env: { PATH: process.env.PATH, WA_DB: join(process.env.CHAT_DIR, "nawla-wa.sqlite") },
      stdio: ["pipe", "pipe", "inherit"],
    })
    const child = worker
    child.on("error", () => console.error("WhatsApp worker unavailable"))
    child.stdin.on("error", () => child.kill())
    child.on("close", () => {
      worker = null
      offline()
      setTimeout(start, 15000).unref()
    })
    createInterface({ input: child.stdout }).on("line", (line) => {
      let event
      try {
        event = JSON.parse(line)
      } catch {
        return
      }
      if (event?.token) return pending.get(event.token)?.(event.ok === true)
      if (event?.qr || typeof event?.connected === "boolean") {
        offline()
        if (event.connected && number.test(event.number)) {
          status.connected = true
          status.number = event.number
        } else if (event.qr) status.qr = Buffer.from(event.qr).toString("base64")
        return
      }
      if (event?.id && status.number)
        inbox.incoming(event).catch(() => console.error("WhatsApp agent unavailable"))
    })
  }
  start()
  return Object.assign(status, { staff: inbox.staff, snapshot: inbox.snapshot })
}
