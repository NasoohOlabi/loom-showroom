import { whatsapp } from "./wa.js"
import { dashboard, icon } from "./dashboard.js"

const $ = (s) => document.querySelector(s),
  form = $("#login"),
  filter = $("nav select"),
  search = $("nav input"),
  list = $("#list")
const labels = {
  received: "جديد",
  preparing: "قيد التجهيز",
  shipped: "تم الشحن",
  delivered: "تم التسليم",
  cancelled: "ملغي",
}
let password = "",
  orders = []
function add(parent, tag, value = "") {
  const el = document.createElement(tag)
  el.textContent = value
  parent.append(el)
  return el
}
function options(select) {
  for (const [key, label] of Object.entries(labels)) select.add(new Option(label, key))
}
options(filter)
const money = (n) => n.toLocaleString("en-US") + " ل.س"
function render() {
  const metrics = $(".metrics")
  metrics.replaceChildren()
  for (const [state, label] of Object.entries(labels))
    add(add(metrics, "div", label), "b", orders.filter((o) => o.state === state).length)
  list.replaceChildren()
  for (const { id, created, state, details: d } of orders) {
    if (filter.value && state !== filter.value) continue
    if (
      ![id, d.name, d.phone, d.city, ...d.lines.map((l) => l.code)]
        .join(" ")
        .toLowerCase()
        .includes(search.value.trim().toLowerCase())
    )
      continue
    const card = add(list, "article")
    const title = add(card, "div", "#" + id + " · " + d.name)
    add(title, "small", new Date(created).toLocaleString("ar-SY"))
    const contact = add(card, "div")
    add(contact, "bdi", d.phone).dir = "ltr"
    add(contact, "small", d.city)
    add(card, "b", money(d.total))
    const select = add(card, "select")
    options(select)
    select.value = select.dataset.state = state
    select.setAttribute("aria-label", "حالة الطلب " + id)
    select.onchange = async () => {
      select.disabled = true
      try {
        await request({ id, state: select.value, previous: state })
        await load()
      } catch {
        select.value = state
      } finally {
        select.disabled = false
      }
    }
    const details = add(card, "details")
    add(details, "summary", "تفاصيل الطلب (" + d.lines.length + ")")
    for (const l of d.lines) {
      const row = add(details, "div")
      row.className = "row"
      add(row, "bdi", l.code + " · " + l.size)
      add(
        row,
        "span",
        (l.mode === "wholesale" ? "جملة" : "مفرق") + " × " + l.count + " · " + l.units + " وحدة",
      )
      add(row, "b", money(l.subtotal))
    }
    if (d.note) add(details, "p", d.note)
  }
  if (!list.children.length) add(list, "p", orders.length ? "لا توجد نتائج مطابقة" : "لم تصل طلبات بعد")
}
async function request(change, target = "orders") {
  const error = $(target === "whatsapp" ? "#wa-error" : "#error")
  error.textContent = ""
  try {
    const response = await fetch("/api/admin/" + target, {
      method: change ? "POST" : "GET",
      headers: { Authorization: "Bearer " + password, "Content-Type": "application/json" },
      body: JSON.stringify(change),
    })
    if (!response.ok) throw Error(String(response.status))
    return await response.json()
  } catch (e) {
    error.textContent =
      {
        401: "كلمة المرور غير صحيحة",
        429: "محاولات كثيرة. حاول بعد دقيقة.",
        409: "تغيّرت البيانات. حدّث الصفحة من زر التحديث ثم أعد المحاولة.",
        502: "تعذّر تأكيد الإرسال. تحقّق من واتساب على الهاتف قبل إعادة المحاولة.",
        422: "تحقق من الكمية المتاحة ورمز المنتج والحقول المطلوبة.",
        503: "يجب ضبط كلمة مرور الإدارة على الخادم.",
      }[e.message] || "تعذّر الاتصال بالخادم"
    throw e
  }
}
async function load() {
  orders = await request()
  render()
}
form.onsubmit = async (e) => {
  e.preventDefault()
  password = $("#login input").value
  form.reset()
  $("#login button").disabled = true
  try {
    const data = await request(undefined, "demo")
    dashboard(data, {
      $,
      add,
      request,
      labels,
      money,
      time,
      load,
      refresh,
      whatsapp: whatsapp($, add, request, time),
    })
    form.hidden = true
    $("section").hidden = $("#logout").hidden = false
  } catch {
    password = ""
  } finally {
    $("#login button").disabled = false
  }
}
$("#logout").onclick = () => location.reload()
$("nav button").onclick = () => load().catch(() => {})
search.oninput = filter.onchange = render
const chats = $("#chats"),
  feed = $("#messages"),
  response = $("#response")
let conversations = [],
  current = 0,
  human = false,
  corrects = null,
  saving = false,
  revision = 0,
  syncId = 0
let visible = [],
  more = false
const time = (ms) => new Date(ms).toLocaleString("ar-SY", { dateStyle: "short", timeStyle: "short" })
function resetCorrection() {
  corrects = null
  $("#correction").hidden = true
  $("#send span").textContent = "إرسال الرد"
}
const drafts = new Map()
const narrowInbox = matchMedia("(max-width: 850px)")
const shortTime = new Intl.DateTimeFormat("ar-SY", { timeStyle: "short" })
const fullDay = new Intl.DateTimeFormat("ar-SY", { dateStyle: "long" })
function today(ms) {
  return new Date(ms).toDateString() === new Date().toDateString()
}
function messageCount(count) {
  if (count === 1) return "رسالة واحدة"
  if (count === 2) return "رسالتان"
  return count + (count % 100 >= 3 && count % 100 <= 10 ? " رسائل" : " رسالة")
}
icon($("#room .chat-avatar"), "visitor")
icon($("#sync"), "reload")
icon($("#send"), "plane")
icon($("#back-to-chats"), "arrow")
icon($("#choose"), "inbox")
function setChat(id) {
  if (current === id) return
  revision++
  if (current) drafts.set(current, { text: response.value, corrects })
  current = id
  visible = []
  feed.replaceChildren()
  const draft = drafts.get(id)
  response.value = draft?.text ?? ""
  resetCorrection()
  if (draft?.corrects) {
    corrects = draft.corrects
    $("#correction").hidden = false
    $("#send span").textContent = "إرسال التصحيح"
  }
  $("#room").hidden = true
  $("#choose").hidden = false
}
function drawChats() {
  const filter = $("#conversation-filter").value
  const matches = conversations.filter((chat) =>
    filter === "negative" ? chat.dislikes : filter === "human" ? chat.human : true,
  )
  if (!matches.some((chat) => chat.id === current)) setChat(narrowInbox.matches ? 0 : (matches[0]?.id ?? 0))
  const focused = document.activeElement?.dataset.conversation
  chats.replaceChildren()
  for (const chat of matches) {
    const button = add(chats, "button")
    const avatar = add(button, "span")
    avatar.className = "chat-avatar"
    icon(avatar, "visitor")
    add(button, "b", "محادثة " + chat.id)
    const stamp = add(
      button,
      "time",
      today(chat.touched)
        ? shortTime.format(chat.touched)
        : new Date(chat.touched).toLocaleDateString("ar-SY"),
    )
    stamp.title = time(chat.touched)
    add(button, "span", chat.last).dir = "auto"
    const status = add(
      button,
      "small",
      (chat.human ? "الفريق" : "المساعد") + " · " + messageCount(chat.total),
    )
    if (chat.latestRole === "customer") add(status, "strong", "بانتظار الرد")
    if (chat.dislikes) add(status, "em", "تقييم سلبي " + chat.dislikes)
    button.dataset.conversation = String(chat.id)
    button.setAttribute("aria-current", String(chat.id === current))
    button.onclick = () => {
      if (saving) return
      setChat(chat.id)
      drawChats()
      void view()
    }
    if (button.dataset.conversation === focused) button.focus({ preventScroll: true })
  }
  const empty = conversations.length ? "لا توجد محادثات مطابقة." : "لا توجد محادثات بعد."
  if (!matches.length) add(chats, "p", empty)
  const hint = current ? "جارٍ تحميل المحادثة…" : empty
  if ($("#choose span").textContent !== hint) $("#choose span").textContent = hint
}
$("#back-to-chats").onclick = () => {
  if (saving) return
  const previous = current
  setChat(0)
  drawChats()
  chats.querySelector('[data-conversation="' + previous + '"]')?.focus()
}
narrowInbox.onchange = () => {
  if (!saving && !$("#inbox").hidden) {
    drawChats()
    void view()
  }
}
function showMessages(data, older) {
  const opening = $("#room").hidden
  $("#choose").hidden = true
  $("#room").hidden = false
  if (opening && narrowInbox.matches) $("#back-to-chats").focus({ preventScroll: true })
  human = data.human
  $("#room-title").textContent = "محادثة " + current
  $("#mode").textContent = human ? "الفريق يرد الآن" : "المساعد يعمل"
  $("#switch-mode").textContent = human ? "استئناف المساعد" : "إيقاف المساعد"
  icon($("#switch-mode"), human ? "play" : "pause")
  $("#pause-note").hidden = human
  const previous = visible
  visible = older ? [...data.messages, ...previous] : data.messages
  const bottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 30
  if (
    !older &&
    JSON.stringify(visible) === JSON.stringify(previous) &&
    more === data.more &&
    feed.children.length
  )
    return
  const oldHeight = feed.scrollHeight
  const oldTop = feed.scrollTop
  more = data.more
  feed.replaceChildren()
  if (more) add(feed, "button", "عرض رسائل أقدم").onclick = () => view(true)
  let date
  for (const msg of visible) {
    const next = today(msg.time) ? "اليوم" : fullDay.format(msg.time)
    if (date !== next) add(feed, "div", next).className = "chat-day"
    date = next
    const row = add(feed, "div")
    row.dataset.role = msg.role
    if (msg.rating < 0) row.dataset.down = ""
    const label = { customer: "الزبون", assistant: "المساعد", staff: "الفريق", store: "المتجر" }[msg.role]
    const line = add(row, "div")
    line.className = "byline"
    add(line, "b", label)
    add(line, "time", shortTime.format(msg.time)).dateTime = new Date(msg.time).toISOString()
    if (msg.rating) add(line, "span", msg.rating > 0 ? "تقييم إيجابي" : "تقييم سلبي")
    if (msg.corrects) add(line, "span", "تصحيح للرد " + msg.corrects)
    add(row, "p", msg.text).dir = "auto"
    if (msg.role === "assistant") {
      const correct = add(row, "button", "تصحيح الرد")
      correct.title = "تصحيح الرد " + msg.id
      correct.className = "secondary quiet"
      icon(correct, "edit")
      correct.onclick = () => {
        if (response.value.trim() && !confirm("استبدال المسودة؟")) return
        corrects = msg.id
        $("#correction").hidden = false
        $("#send span").textContent = "إرسال التصحيح"
        response.value = msg.text
        response.focus()
      }
    }
  }
  if (older) feed.scrollTop = oldTop + feed.scrollHeight - oldHeight
  else if (bottom || !previous.length) feed.scrollTop = feed.scrollHeight
  else feed.scrollTop = oldTop
}
async function view(older = false) {
  if (!current || saving) return
  const token = ++revision
  try {
    const data = await request(
      { id: current, action: "view", before: older ? visible[0]?.id : undefined },
      "chats",
    )
    if (token === revision) showMessages(data, older)
  } catch {
    /* request already displays the error */
  }
}
async function refresh() {
  if (!password || $("#inbox").hidden || saving) return
  const id = ++syncId
  try {
    const { chats: latest, totals } = await request(undefined, "chats")
    if (id !== syncId) return
    conversations = latest
    const metrics = $("#quality")
    metrics.replaceChildren()
    for (const [label, n] of [
      ["المحادثات", latest.length],
      ["ردود المساعد", totals.replies],
      ["تقييم إيجابي", totals.likes],
      ["تقييم سلبي", totals.dislikes],
    ]) {
      add(add(metrics, "div", label), "b", n)
    }
    drawChats()
    if (visible.length <= 80) await view()
  } catch {
    /* request already displays the error */
  }
}
async function change(action) {
  if (!current || saving) return
  const replying = action === "reply"
  if (replying && !response.value.trim()) return
  const id = current
  saving = true
  revision++
  syncId++
  $("#conversation-filter").disabled = true
  $("#send").disabled = $("#switch-mode").disabled = response.disabled = true
  try {
    const data = await request(
      {
        id,
        action,
        text: replying ? response.value.trim() : undefined,
        corrects: replying ? corrects : null,
      },
      "chats",
    )
    if (id !== current) return
    if (replying) {
      drafts.delete(current)
      response.value = ""
      resetCorrection()
    }
    showMessages(data, false)
    feed.scrollTop = feed.scrollHeight
  } catch {
    /* preserve the draft on failure */
  } finally {
    saving = false
    $("#conversation-filter").disabled = false
    $("#send").disabled = $("#switch-mode").disabled = response.disabled = false
    void refresh()
  }
}
$("#conversation-filter").onchange = () => {
  drawChats()
  void view()
}
$("#cancel").onclick = () => {
  resetCorrection()
  response.value = ""
}
$("#switch-mode").onclick = () => change(human ? "resume" : "pause")
$("#respond").onsubmit = (e) => {
  e.preventDefault()
  void change("reply")
}
$("#sync").onclick = () => {
  visible = []
  void refresh()
}
setInterval(() => {
  if (!document.hidden) void refresh()
}, 8000)
