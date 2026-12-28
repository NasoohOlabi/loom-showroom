import { createHash, timingSafeEqual } from "node:crypto"

// Only the hash of the anonymous browser key leaves process memory. The key
// never appears in URLs, staff views or model input.
const hash = (value) => createHash("sha256").update(value).digest()
export const validSession = (key) => typeof key === "string" && /^[0-9a-f]{64}$/.test(key)
export const authorized = (req) =>
  Boolean(process.env.ADMIN_PASSWORD) &&
  timingSafeEqual(hash(req.headers.authorization || ""), hash("Bearer " + process.env.ADMIN_PASSWORD))

export function inbox(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS conversations(
      id INTEGER PRIMARY KEY, client TEXT UNIQUE NOT NULL, human INTEGER NOT NULL DEFAULT 0,
      revision INTEGER NOT NULL DEFAULT 0, touched INTEGER NOT NULL, last_order TEXT
    );
    CREATE TABLE IF NOT EXISTS messages(
      id INTEGER PRIMARY KEY, thread INTEGER NOT NULL REFERENCES conversations(id),
      role TEXT NOT NULL, text TEXT NOT NULL, time INTEGER NOT NULL, rating INTEGER NOT NULL DEFAULT 0,
      corrects INTEGER REFERENCES messages(id)
    );
    CREATE INDEX IF NOT EXISTS messages_thread ON messages(thread,id);
    CREATE INDEX IF NOT EXISTS conversations_recent ON conversations(touched DESC);
  `)
  const pending = new Map()
  const lookup = (key) =>
    db.prepare("SELECT id, human, revision FROM conversations WHERE client=?").get(hash(key).toString("hex"))
  const byId = (id) => db.prepare("SELECT id, human, revision FROM conversations WHERE id=?").get(id)
  function start(key) {
    db.prepare("INSERT OR IGNORE INTO conversations(client,touched) VALUES(?,?)").run(
      hash(key).toString("hex"),
      Date.now(),
    )
    return lookup(key)
  }
  function save(id, role, text, corrects = null) {
    const time = Date.now()
    const result = db
      .prepare("INSERT INTO messages(thread, role, text, time, corrects) VALUES(?,?,?,?,?)")
      .run(id, role, text, time, corrects)
    db.prepare("UPDATE conversations SET touched=? WHERE id=?").run(time, id)
    return { id: result.lastInsertRowid, role, text, time, rating: 0, corrects }
  }
  function transcript(row, before = Number.MAX_SAFE_INTEGER) {
    if (!row) return { human: false, messages: [] }
    const messages = db
      .prepare(
        `SELECT id,role,text,time,rating,corrects FROM messages
      WHERE thread=? AND id<? ORDER BY id DESC LIMIT 81`,
      )
      .all(row.id, before)
    const more = messages.length > 80
    if (more) messages.pop()
    return { human: Boolean(row.human), messages: messages.reverse(), more }
  }
  function summaries() {
    const totals = db
      .prepare(
        `SELECT count(*) AS replies, count(CASE WHEN rating=1 THEN 1 END) AS likes,
      count(CASE WHEN rating=-1 THEN 1 END) AS dislikes FROM messages WHERE role='assistant'`,
      )
      .get()
    const chats = db
      .prepare(
        `SELECT c.id,c.human,c.touched,count(*) AS total,
      SUM(m.role='assistant' AND m.rating=1) AS likes,SUM(m.role='assistant' AND m.rating=-1) AS dislikes,
      (SELECT role FROM messages WHERE thread=c.id ORDER BY id DESC LIMIT 1) AS latestRole,
      (SELECT substr(text,1,100) FROM messages WHERE thread=c.id ORDER BY id DESC LIMIT 1) AS last
      FROM conversations c JOIN messages m ON m.thread=c.id
      GROUP BY c.id ORDER BY c.touched DESC,c.id DESC`,
      )
      .all()
    return { chats, totals }
  }
  function staff(body, reply) {
    const { id, action, text, corrects = null, before } = body
    if (!Number.isSafeInteger(id) || (before !== undefined && !Number.isSafeInteger(before)))
      return reply(400)
    const row = byId(id)
    if (!row) return reply(404)
    if (action === "view") return reply(200, transcript(row, before))
    if (!["pause", "resume", "reply"].includes(action)) return reply(400)
    if (action === "reply") {
      if (typeof text !== "string" || !text.trim() || text.length > 1000 || /NW-[a-f0-9]{32}/i.test(text))
        return reply(400)
      if (
        corrects !== null &&
        (!Number.isSafeInteger(corrects) ||
          !db
            .prepare("SELECT 1 FROM messages WHERE thread=? AND id=? AND role='assistant'")
            .get(id, corrects))
      )
        return reply(400)
    }
    // Changing the revision also invalidates a provider that ignores abort,
    // even if staff resume automation before the provider returns.
    db.exec("BEGIN IMMEDIATE")
    try {
      db.prepare("UPDATE conversations SET human=?, revision=revision+1, touched=? WHERE id=?").run(
        action === "resume" ? 0 : 1,
        Date.now(),
        id,
      )
      if (action === "reply") save(id, "staff", text.trim(), corrects)
      db.exec("COMMIT")
    } catch (error) {
      db.exec("ROLLBACK")
      throw error
    }
    pending.get(id)?.abort()
    return reply(200, transcript(byId(id)))
  }
  function customer(path, body, reply) {
    const { session, id, rating, after } = body
    if (!validSession(session)) return reply(400)
    const row = lookup(session)
    if (path === "/api/chat/history") {
      if (after === undefined || !row) return reply(200, transcript(row))
      if (!Number.isSafeInteger(after) || after < 0) return reply(400)
      const messages = db
        .prepare(
          "SELECT id,role,text,time,rating,corrects FROM messages WHERE thread=? AND id>? ORDER BY id LIMIT 80",
        )
        .all(row.id, after)
      return reply(200, { human: Boolean(row.human), messages })
    }
    if (!Number.isSafeInteger(id) || ![-1, 0, 1].includes(rating)) return reply(400)
    if (
      !row ||
      !db.prepare("UPDATE messages SET rating=? WHERE id=? AND thread=?").run(rating, id, row.id).changes
    )
      return reply(404)
    return reply(200, { rating })
  }
  return {
    customer,
    staff,
    summaries,
    start,
    save,
    pending,
    lookup,
    // The local resolver can follow a selection across short replies without
    // sending a longer or older conversation to the inference provider.
    selections(id, before) {
      return db
        .prepare(
          "SELECT role,text FROM messages WHERE thread=? AND id<? AND time>=? AND role IN ('customer','staff') ORDER BY id DESC LIMIT 10",
        )
        .all(id, before, Date.now() - 20 * 60 * 1000)
        .reverse()
    },
    previous(id, before) {
      return db
        .prepare("SELECT role,text FROM messages WHERE thread=? AND id<? ORDER BY id DESC LIMIT 6")
        .all(id, before)
        .reverse()
    },
    lastState(id) {
      return db
        .prepare("SELECT o.state FROM conversations c JOIN orders o ON o.hash=c.last_order WHERE c.id=?")
        .get(id)?.state
    },
    link(key, orderHash) {
      db.prepare("UPDATE conversations SET last_order=? WHERE id=?").run(orderHash, start(key).id)
    },
    active(row) {
      const current = byId(row.id)
      return current && !current.human && current.revision === row.revision
    },
  }
}
