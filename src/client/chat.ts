import type { Locale, Mode } from "../catalog"
import { get } from "./helpers"

type Options = {
  dialog: HTMLDialogElement
  lang: Locale
  signal: AbortSignal
  session: string
  known: boolean
  cart: () => unknown
  mode: () => Mode
  offer: (item: unknown, reply: HTMLElement, bubble: (value: string) => HTMLElement) => void
}

type Message = {
  id: number
  time: number
  text: string
  role: "customer" | "assistant" | "store" | "staff"
  rating: number
}

const endpoint =
  location.hostname === "nawla.up.railway.app" ? "https://nawla-chat-production.up.railway.app" : ""

// Loaded on first open. No chat requests, scripts or keys are needed for browsing.
export function attachChat({ dialog, lang, signal, session, known, mode, cart, offer }: Options) {
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en)
  const form = get<HTMLFormElement>(dialog, "[data-chat]")
  const input = get<HTMLInputElement>(form, "input")
  const submit = get<HTMLButtonElement>(form, "button[type=submit]")
  const log = get(dialog, "[data-chat-log]")
  const welcome = get(dialog, ".chat-welcome")
  const status = get(form, "[data-chat-status]")
  const choices = Array.from(welcome.querySelectorAll<HTMLButtonElement>("[data-prompt]"))
  const history: string[] = []
  const seen = new Set<number>()
  const format = new Intl.DateTimeFormat(lang, { dateStyle: "short", timeStyle: "short" })
  const formatHour = new Intl.DateTimeFormat(lang, { timeStyle: "short" })
  let lastHour: Date | undefined
  let cursor = 0,
    restoring = known,
    syncing = false,
    sending = false,
    human = false,
    shortcut: number | undefined
  function notice(text = "") {
    status.hidden = !text
    status.textContent = text
  }
  function takeover(value: boolean) {
    human = value
    notice(value ? t("الفريق يتولى المحادثة", "Staff handling this chat") : "")
  }
  async function post(path: string, payload: object) {
    const res = await fetch(endpoint + "/api/chat" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session, ...payload }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(path ? 10000 : 35000)]),
    })
    if (!res.ok) throw Error(String(res.status))
    return res.json()
  }
  function addHour(row: HTMLElement, time: number) {
    const hour = new Date(time)
    hour.setMinutes(0, 0, 0)
    if (hour.getTime() !== lastHour?.getTime()) {
      const divider = document.createElement("span")
      divider.className = "chat-hour"
      const start = document.createElement("time")
      start.dateTime = hour.toISOString()
      start.textContent =
        hour.toDateString() === lastHour?.toDateString() ? formatHour.format(hour) : format.format(hour)
      divider.append(start)
      row.before(divider)
      lastHour = hour
    }
  }
  function stamp(p: HTMLElement, msg: Message) {
    if (seen.has(msg.id)) return
    seen.add(msg.id)
    cursor = Math.max(cursor, msg.id)
    const row = p.parentElement!
    row.dataset.message = String(msg.id)
    row.className = msg.role

    addHour(row, msg.time)

    const at = document.createElement("time")
    at.className = "chat-time"
    at.id = `chat-time-${msg.id}`
    at.dateTime = new Date(msg.time).toISOString()
    at.textContent = format.format(msg.time)
    at.hidden = true
    row.append(at)

    const message = document.createElement("button")
    message.type = "button"
    message.className = "chat-message"
    message.textContent = p.textContent
    message.setAttribute("aria-controls", at.id)
    message.setAttribute("aria-expanded", "false")
    message.onclick = () => {
      at.hidden = !at.hidden
      message.setAttribute("aria-expanded", String(!at.hidden))
      if (!at.hidden) at.scrollIntoView({ block: "nearest" })
    }
    p.replaceChildren(message)
    if (msg.role === "customer") return

    const footer = document.createElement("div")
    footer.className = "chat-reactions"
    row.append(footer)
    let busy = false
    for (const rating of [1, -1]) {
      const button = document.createElement("button")
      button.type = "button"
      button.textContent = rating === 1 ? "👍" : "👎"
      button.setAttribute("aria-label", rating === 1 ? t("أعجبني", "Like") : t("لم يعجبني", "Dislike"))
      button.setAttribute("aria-pressed", String(msg.rating === rating))
      button.onclick = async () => {
        if (busy) return
        busy = true
        const next = msg.rating === rating ? 0 : rating
        try {
          await post("/rate", { id: msg.id, rating: next })
          msg.rating = next
          for (const b of footer.querySelectorAll("button"))
            b.setAttribute("aria-pressed", String(next !== 0 && b === button))
          takeover(human)
        } catch {
          notice(t("تعذّر حفظ التقييم. حاول مجدداً.", "Rating failed. Try again."))
        } finally {
          busy = false
        }
      }
      footer.append(button)
    }
  }
  function bubble(text: string, customer = false) {
    welcome.hidden = true
    log.hidden = false
    const row = document.createElement("div")
    row.className = customer ? "customer" : "assistant"
    const p = document.createElement("p")
    p.dir = "auto"
    p.textContent = text
    row.append(p)
    log.append(row)
    log.scrollTop = log.scrollHeight
    return p
  }
  async function sync() {
    if (!known || syncing || sending || !dialog.open || document.hidden || signal.aborted) return
    syncing = true
    try {
      // A send can finish before the first history request, or after it failed.
      // Its message ID must not become the starting point for restoring history.
      const before = cursor
      const data = await post("/history", { after: restoring ? undefined : cursor || undefined })
      if (sending || before !== cursor || !dialog.open || signal.aborted) return
      takeover(Boolean(data.human))
      const bottom = log.scrollHeight - log.scrollTop - log.clientHeight < 30
      const top = log.scrollTop
      const messages = data.messages as Message[]
      const backfill = restoring && messages.some((row) => row.id < cursor && !seen.has(row.id))
      if (backfill) {
        // Keep existing bubbles (including live cart buttons), then regroup by hour.
        log.querySelectorAll(".chat-hour").forEach((el) => el.remove())
        lastHour = undefined
        history.length = 0
      }
      for (const row of messages) {
        if (seen.has(row.id)) {
          if (!backfill) continue
          const existing = get(log, `[data-message="${row.id}"]`)
          log.append(existing)
          addHour(existing, row.time)
        } else stamp(bubble(row.text, row.role === "customer"), row)
        history.push(row.text.slice(0, 600))
      }
      restoring = false
      log.scrollTop = bottom ? log.scrollHeight : top
    } catch {
      if (restoring && !sending && !signal.aborted)
        notice(t("تعذّر تحميل المحادثة السابقة. سنحاول مجدداً.", "Couldn't load earlier messages. Retrying."))
    } finally {
      syncing = false
    }
  }
  for (const [index, button] of choices.entries()) {
    button.disabled = false
    button.addEventListener(
      "click",
      () => {
        if (sending) return
        shortcut = index
        input.value = button.textContent.trim()
        form.requestSubmit()
        input.focus()
      },
      { signal },
    )
  }
  input.readOnly = false
  input.addEventListener(
    "input",
    () => {
      shortcut = undefined
      input.dir = input.value ? "auto" : dialog.ownerDocument.documentElement.dir
    },
    { signal },
  )
  form.addEventListener(
    "submit",
    async (e) => {
      e.preventDefault()
      const message = input.value.trim()
      if (!message || sending) return
      const quick = shortcut
      shortcut = undefined
      input.value = ""
      input.dir = dialog.ownerDocument.documentElement.dir
      sending = submit.disabled = true
      input.focus()
      const privateCode = /NW-[0-9a-f]{32}/i.test(message)
      const sent = bubble(privateCode ? t("تتبّع الطلب", "Track order") : message, true)
      const reply = bubble(t("لحظة…", "One moment…"))
      reply.className = "pending"
      try {
        const data = await post("", {
          lang,
          mode: mode(),
          page: document.title,
          cart: cart(),
          message,
          shortcut: quick,
          history: history.slice(-6),
        })
        known = true
        const sentMessage = data.messages?.[0] as Message | undefined
        if (sentMessage) {
          sent.textContent = sentMessage.text
          stamp(sent, sentMessage)
        }
        takeover(Boolean(data.human))
        if (human) {
          reply.parentElement?.remove()
          return
        }
        const states: Record<string, string> = {
          received: t("تم الاستلام", "Received"),
          preparing: t("قيد التجهيز", "Preparing"),
          shipped: t("تم الشحن", "Shipped"),
          delivered: t("تم التسليم", "Delivered"),
          cancelled: t("ملغى", "Cancelled"),
        }
        const answer = data.reply || states[data.state] || choices[quick ?? 2]?.dataset.prompt
        if (typeof answer !== "string") throw Error()
        const replyMessage = data.messages?.[1] as Message | undefined
        reply.textContent = replyMessage?.text ?? answer
        if (!privateCode) history.push(message, answer.slice(0, 600))
        if (data.action === "add") offer(data, reply, bubble)
        if (replyMessage) stamp(reply, replyMessage)
      } catch (error) {
        if (error instanceof Error && ["409", "429"].includes(error.message)) {
          if (!input.value) {
            input.value = message
            input.dir = "auto"
            shortcut = quick
            sent.parentElement?.remove()
          }
          reply.textContent = t(
            "انتظر شوي، وبعدين أرسل رسالتك مرة تانية.",
            "Wait a moment, then send your message again.",
          )
        } else {
          reply.textContent = t("المحادثة غير متاحة حالياً.", "Chat is currently unavailable.")
        }
      } finally {
        reply.className = ""
        sending = submit.disabled = false
        log.scrollTop = log.scrollHeight
      }
    },
    { signal },
  )
  const timer = window.setInterval(sync, 4000)
  signal.addEventListener("abort", () => clearInterval(timer), { once: true })
  document.addEventListener("visibilitychange", sync, { signal })
  if (restoring) notice(t("جارٍ تحميل المحادثة السابقة…", "Loading earlier messages…"))
  return () => {
    void sync()
  }
}
