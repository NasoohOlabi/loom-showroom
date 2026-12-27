const $ = (s) => document.querySelector(s),
  form = $("form"),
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
  $("#error").textContent = ""
  try {
    const response = await fetch("/api/admin/" + target, {
      method: change ? "POST" : "GET",
      headers: { Authorization: "Bearer " + password, "Content-Type": "application/json" },
      body: JSON.stringify(change),
    })
    if (!response.ok) throw Error(String(response.status))
    return await response.json()
  } catch (e) {
    $("#error").textContent =
      {
        401: "كلمة المرور غير صحيحة",
        429: "محاولات كثيرة. حاول بعد دقيقة.",
        409: "تغيّرت الحالة. حدّث الطلبات.",
        503: "يجب ضبط كلمة مرور الإدارة على الخادم.",
      }[e.message] || "تعذّر الاتصال بالخادم"
    throw e
  }
}
async function load() {
  orders = await request()
  form.hidden = true
  $("section").hidden = $("#logout").hidden = false
  render()
}
form.onsubmit = (e) => {
  e.preventDefault()
  password = $("form input").value
  form.reset()
  load().catch(() => {
    password = ""
  })
}
$("#logout").onclick = () => location.reload()
$("nav button").onclick = () => load().catch(() => {})
search.oninput = filter.onchange = render
async function pairing() {
  if (!$("#wa").open || !password) return
  try {
    const response = await fetch("/api/admin/whatsapp", {
      headers: { Authorization: "Bearer " + password },
    })
    if (!response.ok) throw Error()
    const { number, qr } = await response.json()
    $("#wa-status").textContent = number
      ? "متصل +" + number
      : qr
        ? "امسح الرمز من الأجهزة المرتبطة في واتساب المتجر"
        : "بانتظار الاتصال"
    const img = $("#wa img")
    img.hidden = !qr
    if (qr) img.src = "data:image/svg+xml;base64," + qr
    else img.removeAttribute("src")
  } catch {
    $("#wa-status").textContent = "تعذّر الاتصال"
  }
}
$("#wa").ontoggle = pairing
setInterval(pairing, 5000)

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
  $("#send").textContent = "إرسال الرد"
}
const drafts = new Map()
function selectChat(id) {
  if (saving) return
  if (current !== id) {
    if (current) drafts.set(current, { text: response.value, corrects })
    current = id
    visible = []
    const draft = drafts.get(id)
    response.value = draft?.text ?? ""
    resetCorrection()
    if (draft?.corrects) {
      corrects = draft.corrects
      $("#correction").hidden = false
      $("#send").textContent = "إرسال التصحيح"
    }
    $("#room").hidden = true
    $("#choose").hidden = false
    drawChats()
  }
  void view()
}
function drawChats() {
  const filter = $("#conversation-filter").value
  const focused = document.activeElement?.dataset.conversation
  chats.replaceChildren()
  for (const chat of conversations) {
    if ((filter === "negative" && !chat.dislikes) || (filter === "human" && !chat.human)) continue
    const button = add(chats, "button", "محادثة " + chat.id + " · " + (chat.human ? "الفريق" : "المساعد"))
    add(
      button,
      "small",
      time(chat.touched) + " · " + chat.total + " رسالة" + (chat.dislikes ? " · 👎 " + chat.dislikes : ""),
    )
    if (chat.latestRole === "customer") add(button, "b", "بانتظار الرد")
    add(button, "div", chat.last).dir = "auto"
    button.dataset.conversation = String(chat.id)
    button.setAttribute("aria-current", String(chat.id === current))
    button.onclick = () => selectChat(chat.id)
    if (button.dataset.conversation === focused) button.focus({ preventScroll: true })
  }
  if (!chats.children.length) add(chats, "p", "لا توجد محادثات مطابقة.")
}
function showMessages(data, older) {
  $("#choose").hidden = true
  $("#room").hidden = false
  human = data.human
  $("#room-title").textContent = "محادثة " + current
  $("#mode").textContent = human ? "الفريق يرد الآن" : "المساعد يعمل"
  $("#switch-mode").textContent = human ? "استئناف المساعد" : "إيقاف المساعد"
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
  more = data.more
  feed.replaceChildren()
  if (more) add(feed, "button", "عرض رسائل أقدم").onclick = () => view(true)
  for (const msg of visible) {
    const row = add(feed, "div")
    row.dataset.role = msg.role
    if (msg.rating < 0) row.dataset.down = ""
    const label = { customer: "الزبون", assistant: "المساعد", staff: "الفريق", store: "المتجر" }[msg.role]
    const score = msg.rating > 0 ? " · 👍" : msg.rating < 0 ? " · 👎" : ""
    add(
      row,
      "small",
      label + " · " + time(msg.time) + score + (msg.corrects ? " · تصحيح للرد " + msg.corrects : ""),
    )
    add(row, "p", msg.text).dir = "auto"
    if (msg.role === "assistant") {
      const correct = add(row, "button", "تصحيح الرد " + msg.id)
      correct.className = "secondary"
      correct.onclick = () => {
        if (response.value.trim() && !confirm("استبدال المسودة؟")) return
        corrects = msg.id
        $("#correction").hidden = false
        $("#send").textContent = "إرسال التصحيح"
        response.value = msg.text
        response.focus()
      }
    }
  }
  if (older) feed.scrollTop = feed.scrollHeight - oldHeight
  else if (bottom || !previous.length) feed.scrollTop = feed.scrollHeight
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
    $("#send").disabled = $("#switch-mode").disabled = response.disabled = false
    void refresh()
  }
}
function tab(open) {
  $("#orders").hidden = open
  $("#inbox").hidden = !open
  $("#inbox-tab").setAttribute("aria-pressed", String(open))
  $("#orders-tab").setAttribute("aria-pressed", String(!open))
  if (open) void refresh()
  else load().catch(() => {})
}
$("#inbox-tab").onclick = () => tab(true)
$("#orders-tab").onclick = () => tab(false)
$("#conversation-filter").onchange = drawChats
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
