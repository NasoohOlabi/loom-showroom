import { test } from "node:test"
import assert from "node:assert/strict"
import { DatabaseSync } from "node:sqlite"
import { sessions } from "./whatsapp.mjs"

test("WhatsApp handoff invalidates a late reply, stays per contact and only uses confirmed sends", async (t) => {
  const db = new DatabaseSync(":memory:")
  t.after(() => db.close())
  const status = { number: "963912345670" }
  const sent = []
  let finish
  const wa = sessions(
    db,
    status,
    async ({ text }) => (text === "slow" ? new Promise((r) => (finish = r)) : "automatic"),
    async (...args) => {
      sent.push(args)
      return args[2] !== "fail"
    },
  )
  const alice = { id: "a", phone: "963911111111", chat: "1234567@lid", text: "slow" }
  const bob = { id: "a", phone: "963922222222", chat: "963922222222@s.whatsapp.net", text: "hello" }
  const pending = wa.incoming(alice)
  const [first] = wa.snapshot().chats
  assert(first.thinking)
  const act = (body, code = 200) =>
    wa.staff({ account: status.number, id: first.id, ...body }, (status, data) => {
      assert.equal(status, code)
      return data
    })
  let result = await act({ action: "pause", revision: first.revision })
  finish("late")
  await pending
  assert.equal(sent.length, 0)
  assert.equal(result.chats[0].human, 1)
  await wa.incoming(alice)
  assert.equal(wa.snapshot(first.id).messages.length, 1)
  await wa.incoming({ ...alice, id: "b", text: "NW-" + "a".repeat(32) })
  assert.equal(wa.snapshot(first.id).messages.at(-1).text, "[private]")
  await wa.incoming(bob)
  assert.deepEqual(sent, [[status.number, bob.chat, "automatic"]])
  await act({ action: "reply", text: "old", revision: result.chats[0].revision }, 409)
  const revision = wa.snapshot().chats.find((c) => c.id === first.id).revision
  result = await act({ action: "reply", revision, text: "manual", chat: bob.chat, phone: bob.phone })
  assert.deepEqual(sent.at(-1), [status.number, alice.chat, "manual"])
  assert.equal(result.messages.at(-1).role, "staff")
  await act({ action: "reply", revision: revision + 1, text: "fail" }, 502)
  assert.equal(wa.snapshot(first.id).messages.at(-1).text, "manual")
  await act({ action: "resume", revision: revision + 2 })
  await wa.incoming({ ...alice, id: "c", text: "next" })
  assert.equal(sent.at(-1)[2], "automatic")
  await act({ action: "automation", automatic: false, revision: 0 })
  await act({ action: "automation", automatic: true, revision: 0 }, 409)
  await wa.incoming({ ...bob, id: "d" })
  assert.equal(sent.length, 4)
  assert.equal(sessions(db, status).snapshot().automatic, false)
  status.number = "963933333333"
  assert.equal(wa.snapshot(first.id).chats.length, 0)
  await act({ action: "reply", revision: revision + 4, text: "wrong account" }, 409)
  assert.equal(sent.length, 4)
})
