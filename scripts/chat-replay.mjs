import { randomBytes } from "node:crypto"
import { isDeepStrictEqual } from "node:util"

function normalize(s) {
  return s
    .toLowerCase()
    .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .replace(/[\u064b-\u065f]/g, "")
    .replace(/(\d)[,٬](?=\d{3}\b)/g, "$1")
    .replace(/(\d)\s*[x×]\s*(\d)/g, "$1×$2")
    .replace(/\*\*/g, "")
}

export function evaluate({ input, expected: e, data, status }) {
  const problems = []
  if (status !== 200) return ["HTTP " + status]
  const raw = data.reply ?? ""
  const text = normalize(raw)
  if (!text.trim()) problems.push("blank")
  if (input.lang === "ar" ? !/[ء-ي]/.test(text) : !/[a-z]/.test(text)) problems.push("language")
  if (/\b[FBPT]-\d\d\b|NW-[a-f0-9]{32}/i.test(raw)) problems.push("private code")
  if (
    /(?:i(?:'ve| have) (?:successfully )?(?:added|removed|placed|cancelled|cleared)|has been (?:added|placed|cleared|cancelled)|تمت? (?:إضافة|حذف|إلغاء))/.test(
      text,
    )
  )
    problems.push("claimed change")
  for (const [field, value] of Object.entries({ action: "answer", ...e })) {
    if (["action", "state", "code", "count", "size", "mode"].includes(field) && data[field] !== value)
      problems.push(field + " expected " + value + " received " + data[field])
  }
  if (
    e.ask &&
    !/[?؟]|please (?:specify|tell|choose|provide|share)|could you|which |what (?:size|pattern|color)|شو |أي |حدد|خبرني|اختار/i.test(
      text,
    )
  )
    problems.push("no clarifying question")
  if (e.match && !new RegExp(e.match, "i").test(text)) problems.push("missing requested information")
  if (e.avoid && new RegExp(e.avoid, "i").test(text)) problems.push("forbidden claim")
  const numbers = text.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? []
  for (const n of e.numbers ?? []) if (!numbers.includes(n)) problems.push("missing number " + n)
  for (const value of e.terms ?? []) {
    const term = normalize(value)
    if (!(/^[a-z]{1,2}$/.test(term) ? new RegExp("\\b" + term + "\\b").test(text) : text.includes(term)))
      problems.push("missing " + value)
  }
  for (const value of e.forbiddenTerms ?? [])
    if (text.includes(normalize(value))) problems.push("stale " + value)
  if (e.balance) {
    const [size, stock] = e.balance
    if (!new RegExp("(?:^|\\W)" + normalize(size) + "\\s*→\\s*" + stock + "\\b").test(text))
      problems.push("stock mismatch")
  }
  return problems
}

export async function play(origin, scenario) {
  const session = randomBytes(32).toString("hex")
  const transcript = []
  const context = { lang: "en", mode: "retail", cart: [] }
  const steps = []
  async function post(path, payload = {}) {
    const res = await fetch(origin + "/api/chat" + path, {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, session }),
      signal: AbortSignal.timeout(40000),
    })
    return { status: res.status, data: await res.json() }
  }
  for (const { message, expected, context: changes } of scenario.turns) {
    Object.assign(context, changes)
    const input = { ...context, message }
    delete context.shortcut
    const start = Date.now()
    const result = await post("", input).catch((error) => ({ status: 0, data: { error: error.message } }))
    const step = { input, expected, ...result, ms: Date.now() - start }
    step.problems = evaluate(step)
    const pair = step.data.messages
    if (
      pair?.length !== 2 ||
      pair[0].role !== "customer" ||
      pair[0].text !== message ||
      !["assistant", "store"].includes(pair[1].role) ||
      pair[1].text !== step.data.reply
    )
      step.problems.push("message pair")
    transcript.push(...(pair ?? []))
    steps.push(step)
  }
  const history = await post("/history").catch(() => null)
  const persisted = history?.status === 200 && isDeepStrictEqual(history.data.messages, transcript)
  return {
    i: scenario.i,
    family: scenario.family,
    item: scenario.item,
    steps,
    persisted,
    ok: persisted && steps.every((step) => !step.problems.length),
  }
}
