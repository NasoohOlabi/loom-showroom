import { desk } from "./desk.js"
const icons = {
  wa: "M20.5 11.6a8.6 8.6 0 0 1-12.6 7.7l-5 1.4 1.4-4.9A8.6 8.6 0 1 1 20.5 11.6ZM8 7c-1 0-1.6 1.5-1.1 3.2a11 11 0 0 0 6.9 6.5c1.6.4 3.2-.5 3.2-1.6l-3-1.7-1.3 1a9 9 0 0 1-3.1-3.1l1-1.3L9 7Z",
  home: "M3 10 12 3l9 7v11h-7v-7h-4v7H3z",
  sales: "M4 7h16l1 14H3L4 7Zm4 2V6a4 4 0 0 1 8 0v3",
  stock: "m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5",
  moves: "M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4",
  purchases:
    "M2 5h12v12H8m-4 0H2V5Zm12 4h4l4 5v3h-2m-4 0h-2M8 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm12 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  clients: "M15 21v-2a6 6 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM17 4q6 3 0 6m1 4q4 1 4 7",
  orders: "M3 10v11h18V10M2 9l2-6h16l2 6q-3 6-7 0-3 6-6 0-4 6-7 0ZM9 21v-6h6v6",
  inbox: "M21 11.5a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.4-5A9 9 0 1 1 21 11.5ZM8 10h8m-8 4h5",
  settings: "M3 6h6m4 0h8M3 18h10m4 0h4M13 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM17 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  more: "M4 6h16M4 12h16M4 18h16",
  reload: "M3 11a9 9 0 1 1 2.5 7M3 4v7h7",
  plus: "M5 12h14M12 5v14",
  visitor: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0",
  plane: "M21 3 2 12l19 9-4-9 4-9ZM17 12H2",
  edit: "m15 5 4 4M4 16 17 3a2.83 2.83 0 0 1 4 4L8 20l-5 1Z",
  pause: "M8 5v14m8-14v14",
  play: "M6 4v16l13-8Z",
  arrow: "m14 6-6 6 6 6",
}
export function icon(button, name) {
  const ns = "http://www.w3.org/2000/svg"
  const svg = document.createElementNS(ns, "svg")
  const path = document.createElementNS(ns, "path")
  svg.setAttribute("viewBox", "0 0 24 24")
  svg.setAttribute("aria-hidden", "true")
  path.setAttribute("d", icons[name])
  svg.append(path)
  button.prepend(svg)
}
const sum = (list) => list.reduce((s, o) => s + o.total, 0)
const level = (p) => (!p.stock ? "empty" : p.stock <= p.min ? "low" : "ready")
const stockLabels = { empty: "نفد المخزون", low: "مخزون منخفض", ready: "متوفر" }
const purchaseLabels = { pending: "بانتظار الاستلام", received: "تم الاستلام", cancelled: "ملغى" }
const headings = {
  home: "نظرة عامة",
  sales: "الطلبات",
  stock: "المنتجات والمخزون",
  moves: "حركة المخزون",
  clients: "العملاء",
  purchases: "المشتريات",
}
const filters = {
  sales: ["رقم أو اسم أو منتج", { "": "كل الحالات", paid: "مدفوع", due: "غير مدفوع" }],
  stock: ["اسم أو رمز أو مقاس", { "": "كل المنتجات", ...stockLabels }],
  purchases: ["المورّد أو المنتج", { "": "كل المشتريات", ...purchaseLabels }],
  moves: ["المنتج أو سبب الحركة", { "": "كل الحركات", in: "وارد", out: "صادر" }],
  clients: ["اسم العميل أو المدينة", { "": "كل العملاء", repeat: "عملاء متكررون" }],
}
const samsung = /SamsungBrowser|SM-[A-Z0-9]+|SAMSUNG/i
function appearance() {
  let pref = "auto"
  try {
    pref = localStorage.getItem("admin-appearance") || pref
  } catch {}
  let detected = samsung.test(navigator.userAgent)
  function apply(value) {
    pref = value
    document.documentElement.dataset.ui = pref === "auto" ? (detected ? "one" : "material") : pref
  }
  apply(pref)
  if (!detected && navigator.userAgentData?.mobile) {
    navigator.userAgentData
      .getHighEntropyValues?.(["model"])
      .then(({ model }) => {
        detected = samsung.test(model)
        apply(pref)
      })
      .catch(() => {})
  }
  return {
    get: () => pref,
    set(value) {
      apply(value)
      try {
        localStorage.setItem("admin-appearance", value)
      } catch {}
    },
  }
}
const ui = appearance()

export function dashboard(data, { $, add, request, labels, money, time, load, refresh, whatsapp }) {
  const content = $("#content"),
    query = $("#query"),
    scope = $("#scope"),
    create = $("#create")
  const modal = $("#modal"),
    fields = $("#fields"),
    editor = $("#editor"),
    submit = $("#submit")
  const tabs = [...document.querySelectorAll(".tabs button")]
  let page,
    range = 7,
    timer,
    busy = false
  const bySku = (sku) => data.products.find((p) => p.sku === sku)
  const quantity = (p, n = p.stock) => n.toLocaleString("en-US") + " " + p.unit
  function block(parent, cls, tag = "div", text = "") {
    const el = add(parent, tag, text)
    el.className = cls
    return el
  }
  function button(parent, text, action, cls = "quiet") {
    const el = block(parent, cls, "button", text)
    el.type = "button"
    el.onclick = action
    return el
  }
  function select(parent, label, choices, value) {
    const el = add(parent, "select")
    el.setAttribute("aria-label", label)
    setOptions(el, choices)
    el.value = value
    return el
  }
  function setOptions(el, choices) {
    el.replaceChildren()
    for (const [key, text] of Object.entries(choices)) el.add(new Option(text, key))
  }
  function panel(parent, title, link, action) {
    const el = block(parent, "panel")
    if (title) {
      const head = block(el, "bar")
      add(head, "h2", title)
      if (link) button(head, link, action)
    }
    return el
  }
  function notify(message) {
    clearTimeout(timer)
    $("#toast").textContent = message
    timer = setTimeout(() => ($("#toast").textContent = ""), 3000)
  }
  function navigate(next, filter = "", term = "") {
    page = next
    $("#desk").hidden = next !== "desk"
    $("#ask").setAttribute("aria-pressed", String(next === "desk"))
    $("#error").textContent = ""
    $("#menu").close()
    $("#orders").hidden = next !== "orders"
    $("#inbox").hidden = next !== "inbox"
    $("#demo").hidden = !headings[next]
    whatsapp(next === "wa")
    for (const tab of tabs) tab.setAttribute("aria-pressed", String(tab.dataset.page === next))
    $("#more").setAttribute(
      "aria-pressed",
      String(["purchases", "moves", "orders", "inbox", "wa"].includes(page)),
    )
    window.scrollTo(0, 0)
    if (next === "desk") return
    if (next === "wa") return
    if (next === "inbox") return void refresh()
    if (next === "orders") return void load().catch(() => {})
    $("#heading").textContent = headings[page]
    const inventory = page === "stock"
    const buying = page === "purchases" || page === "moves"
    create.textContent = inventory ? "منتج جديد" : buying ? "شراء جديد" : "طلب جديد"
    icon(create, "plus")
    create.onclick = () => (inventory ? productForm() : buying ? purchaseForm() : orderForm())
    $("#filters").hidden = page === "home"
    query.value = term
    if (filters[page]) {
      const [placeholder, options] = filters[page]
      query.placeholder = placeholder
      setOptions(scope, page === "sales" ? { ...options, ...labels } : options)
      scope.value = filter
    }
    draw()
  }
  function identity(parent, p) {
    const item = block(parent, "identity")
    if (p.photo) block(item, "thumb", "span").dataset.photo = p.photo
    const text = add(item, "div", p.name)
    add(text, "small", p.sku).dir = "ltr"
    return item
  }
  function stats(parent, entries) {
    const row = block(parent, "summary")
    for (const [name, value] of entries) add(add(row, "div", name), "b", value)
  }
  function overview() {
    const grid = block(content, "overview")
    const report = panel(grid, "قيمة الطلبات")
    const period = select(
      report.firstChild,
      "الفترة",
      { 7: "آخر 7 أيام", 14: "آخر 14 يوماً", 30: "آخر 30 يوماً" },
      String(range),
    )
    period.onchange = () => {
      range = Number(period.value)
      draw()
    }
    const dates = Array.from({ length: range }, (_, i) => {
      const date = new Date()
      date.setHours(0, 0, 0, 0)
      date.setDate(date.getDate() + i - range + 1)
      return date
    })
    const active = data.orders.filter((o) => o.state !== "cancelled" && o.created >= dates[0])
    const total = sum(active)
    stats(report, [
      ["المبيعات دون الملغاة", money(total)],
      ["عدد الطلبات", active.length],
      ["متوسط الطلب", money(active.length ? Math.round(total / active.length) : 0)],
    ])
    const days = dates.map((d, i) =>
      sum(active.filter((o) => o.created >= d && (!dates[i + 1] || o.created < dates[i + 1]))),
    )
    const max = Math.max(1, ...days)
    const chart = block(report, "chart")
    const legend = add(report, "small")
    legend.setAttribute("aria-live", "polite")
    for (const [i, d] of dates.entries()) {
      const date = d.getDate() + "/" + (d.getMonth() + 1)
      const caption = date + " · " + money(days[i])
      const bar = button(chart, "", () => highlight(), "day")
      function highlight() {
        chart.querySelector("[aria-pressed=true]")?.setAttribute("aria-pressed", "false")
        bar.setAttribute("aria-pressed", "true")
        legend.textContent = caption
      }
      bar.setAttribute("aria-label", caption)
      bar.onfocus = highlight
      bar.onmouseenter = highlight
      const fill = add(bar, "span")
      fill.style.height = (days[i] / max) * 100 + "%"
      if (i % Math.ceil(range / 7) === 0) add(bar, "small", date)
      if (i === range - 1) highlight()
    }
    const queue = panel(grid, "بحاجة إلى متابعة")
    for (const [state, title] of [
      ["received", "طلبات جديدة"],
      ["preparing", "قيد التجهيز"],
      ["shipped", "قيد التوصيل"],
      ["empty", "منتجات نافدة"],
      ["low", "مخزون منخفض"],
    ]) {
      const inventory = Boolean(stockLabels[state])
      const count = inventory
        ? data.products.filter((p) => level(p) === state).length
        : data.orders.filter((o) => o.state === state).length
      const link = button(queue, "", () => navigate(inventory ? "stock" : "sales", state), "task")
      block(link, "pill " + state, "b", count)
      add(link, "span", title)
      icon(link, "arrow")
    }
    const recent = panel(grid, "أحدث الطلبات", "كل الطلبات", () => navigate("sales"))
    for (const o of data.orders.slice(0, 5)) orderRow(recent, o, true)
    const alerts = panel(grid, "تنبيهات المخزون", "عرض الكل", () => navigate("stock"))
    const low = data.products.filter((p) => p.stock <= p.min).sort((a, b) => a.stock - b.stock)
    for (const p of low.slice(0, 5)) {
      const row = button(alerts, "", () => adjustForm(p), "entry alert")
      identity(row, p)
      block(row, "pill " + level(p), "span", p.stock ? quantity(p) : "نفد")
    }
    if (!low.length) add(alerts, "p", "كل الأصناف فوق حدّ التنبيه.")
  }
  function orderRow(parent, o, compact = false) {
    const row = block(parent, "entry order")
    const title = button(row, "", () => orderDetails(o), "name")
    add(title, "bdi", "#" + o.id).dir = "ltr"
    add(title, "span", o.name)
    add(title, "small", o.city + " · " + time(o.created))
    if (!compact && o.state !== "cancelled")
      block(row, o.paid ? "good pill" : "low pill", "span", o.paid ? "مدفوع" : "غير مدفوع")
    add(row, "b", money(o.total))
    const badge = button(row, labels[o.state], () => orderDetails(o), "pill")
    badge.setAttribute("aria-label", labels[o.state] + " · تفاصيل الطلب #" + o.id)
    badge.dataset.state = o.state
  }
  function draw() {
    content.replaceChildren()
    if (page === "home") return overview()
    const term = query.value.toLowerCase().trim()
    const matches = (...parts) => parts.join(" ").toLowerCase().includes(term)
    const has = (value) => !scope.value || scope.value === value
    const list = panel(content)
    const heading = add(list, "h2")
    let count = 0
    if (page === "sales") {
      const rows = data.orders.filter(
        (o) =>
          (has(o.state) || (o.state !== "cancelled" && has(o.paid ? "paid" : "due"))) &&
          matches("#" + o.id, o.name, o.city, ...o.lines.flatMap((l) => [l.sku, l.name])),
      )
      count = rows.length
      heading.textContent = "الطلبات (" + count + ")"
      const active = rows.filter((o) => o.state !== "cancelled")
      const collected = sum(active.filter((o) => o.paid))
      add(
        list,
        "small",
        "الإجمالي دون الملغاة " +
          money(sum(active)) +
          " · المحصّل " +
          money(collected) +
          " · المتبقي " +
          money(sum(active) - collected),
      )
      for (const o of rows) orderRow(list, o)
    }
    if (page === "stock") {
      const rows = data.products.filter((p) => has(level(p)) && matches(p.name, p.sku))
      count = rows.length
      heading.textContent = "الأصناف (" + count + ")"
      add(
        list,
        "small",
        "قيمة المخزون بسعر المبيع · " + money(rows.reduce((n, p) => n + p.stock * p.price, 0)),
      )
      for (const p of rows) {
        const row = block(list, "entry stock")
        identity(row, p)
        const price = add(row, "div", money(p.price))
        add(price, "small", "لكل " + p.unit)
        const balance = add(row, "div", quantity(p))
        add(balance, "small", "حدّ التنبيه " + p.min)
        block(row, "pill " + level(p), "span", stockLabels[level(p)])
        const actions = block(row, "actions")
        button(actions, "تعديل", () => productForm(p))
        button(actions, "السجل", () => navigate("moves", "", p.sku))
        button(actions, "شراء", () => purchaseForm(p))
        button(actions, "حركة مخزون", () => adjustForm(p), "soft")
      }
    }
    if (page === "purchases") {
      const rows = data.purchases.filter(
        (b) => has(b.state) && matches("#" + b.id, b.supplier, b.sku, bySku(b.sku).name),
      )
      count = rows.length
      heading.textContent = "أوامر الشراء (" + count + ")"
      const pending = rows.filter((b) => b.state === "pending")
      add(
        list,
        "small",
        "بانتظار الاستلام " + pending.length + " · " + money(pending.reduce((n, b) => n + b.cost * b.qty, 0)),
      )
      for (const b of rows) {
        const row = block(list, "entry stock")
        const p = bySku(b.sku)
        identity(row, p)
        const supplier = add(row, "div", b.supplier + " · #" + b.id)
        add(supplier, "small", time(b.created))
        const price = add(row, "div", money(b.qty * b.cost))
        add(price, "small", quantity(p, b.qty) + " × " + money(b.cost))
        const badge = block(row, "pill", "span", purchaseLabels[b.state])
        badge.dataset.state = b.state === "received" ? "delivered" : b.state
        if (b.state === "pending") button(row, "استلام أو إلغاء", () => receiveForm(b), "soft")
        else add(row, "small", time(b.closed))
      }
    }
    if (page === "moves") {
      const exact = data.products.find((p) => p.sku.toLowerCase() === term)
      for (const m of data.moves) {
        const p = bySku(m.sku)
        if (!has(m.delta > 0 ? "in" : "out") || (exact ? exact !== p : !matches(m.sku, p.name, m.reason)))
          continue
        count++
        const row = block(list, "entry movement")
        identity(row, p)
        const details = add(row, "div", m.reason)
        add(details, "small", time(m.created))
        block(
          row,
          m.delta > 0 ? "pill good" : "pill empty",
          "b",
          (m.delta > 0 ? "وارد " : "صادر ") + quantity(p, Math.abs(m.delta)),
        )
        add(row, "span", "الرصيد " + quantity(p, m.balance))
      }
      heading.textContent = "الحركات (" + count + ")"
    }
    if (page === "clients") {
      const groups = new Map()
      for (const o of data.orders) {
        const key = JSON.stringify([o.name, o.city])
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push(o)
      }
      for (const history of groups.values()) {
        const { name, city, created } = history[0]
        const active = history.filter((o) => o.state !== "cancelled")
        if (!matches(name, city) || (scope.value && active.length < 2)) continue
        count++
        const row = block(list, "entry client")
        const person = add(row, "div", name)
        add(person, "small", city)
        const total = add(row, "div", money(sum(active)))
        add(total, "small", "عدد الطلبات غير الملغاة " + active.length)
        const last = add(row, "div", "آخر طلب")
        add(last, "small", time(created))
        button(row, "سجل الطلبات", () => {
          const body = openEditor(name + " · " + city)
          for (const o of history) orderRow(body, o, true)
        })
        button(row, "طلب جديد", () => orderForm({ name, city }), "soft")
      }
      heading.textContent = "العملاء (" + count + ")"
    }
    if (!count) {
      add(list, "p", "لا توجد نتائج مطابقة.")
      button(list, "مسح التصفية", () => navigate(page))
    }
  }

  function openEditor(title, save, caption = "حفظ") {
    $("#edit-title").textContent = title
    fields.replaceChildren()
    $("#editor p").textContent = ""
    submit.hidden = !save
    submit.textContent = caption
    submit.disabled = false
    $("#dismiss").textContent = save ? "إلغاء" : "إغلاق"
    editor.onsubmit = async (e) => {
      e.preventDefault()
      if (busy || !save) return
      const change = save()
      if (!change) return
      submit.disabled = true
      busy = true
      try {
        data = await request({ ...change, rev: data.rev }, "demo")
        modal.close()
        if (change.action === "order") navigate("sales")
        else if (change.action === "buy") navigate("purchases")
        else if (change.action === "product" && !change.edit) navigate("stock")
        else if (change.action === "reset") navigate("home")
        else draw()
        notify(change.action === "order" ? "تم إنشاء الطلب #" + data.orders[0].id : "تم الحفظ")
      } catch (e) {
        $("#editor p").textContent = $("#error").textContent
        $("#error").textContent = ""
        submit.disabled = e.message === "409"
      } finally {
        busy = false
      }
    }
    if (!modal.open) modal.showModal()
    queueMicrotask(() =>
      fields.querySelector("input:enabled,select:enabled,button:enabled")?.focus({ preventScroll: true }),
    )
    modal.scrollTop = 0
    return fields
  }
  function input(parent, title, value = "", min) {
    const el = add(add(parent, "label", title), "input")
    el.required = true
    el.maxLength = 70
    if (min !== undefined) {
      el.type = "number"
      el.min = min
      el.max = 1000000
      el.inputMode = "numeric"
    } else el.pattern = ".*\\S.*"
    el.value = value
    return el
  }
  function orderDetails(o) {
    openEditor(
      "تفاصيل الطلب #" + o.id,
      () => ({ action: "state", id: o.id, state: state.value, paid: payment.value === "paid" }),
      "حفظ التغييرات",
    )
    add(fields, "b", o.name + " · " + o.city)
    add(fields, "small", time(o.created))
    for (const l of o.lines) {
      const row = block(fields, "entry")
      identity(row, { ...l, photo: bySku(l.sku).photo })
      const subtotal = add(row, "div", money(l.price * l.qty))
      add(subtotal, "small", quantity(l, l.qty) + " × " + money(l.price))
    }
    block(fields, "total", "b", "الإجمالي " + money(o.total))
    const state = select(add(fields, "label", "حالة الطلب"), "حالة الطلب", labels, o.state)
    const payment = select(
      add(fields, "label", "حالة الدفع"),
      "حالة الدفع",
      { due: "غير مدفوع", paid: "مدفوع" },
      o.paid ? "paid" : "due",
    )
    const note = add(fields, "small")
    state.onchange = payment.onchange = () => {
      payment.parentElement.hidden = state.value === "cancelled"
      submit.disabled = state.value === o.state && o.paid === (payment.value === "paid")
      note.textContent =
        state.value === o.state
          ? ""
          : state.value === "cancelled"
            ? "ستعود الكميات إلى المخزون ويُستبعد المبلغ من التحصيل التجريبي."
            : o.state === "cancelled"
              ? "سيُخصم المخزون من جديد."
              : ""
    }
    state.onchange()
  }
  function purchaseForm(product = data.products[0], units = 1) {
    openEditor(
      "أمر شراء",
      () => ({
        action: "buy",
        supplier: supplier.value,
        sku: item.value,
        qty: qty.valueAsNumber,
        cost: cost.valueAsNumber,
      }),
      "تسجيل الشراء",
    )
    const supplier = input(fields, "اسم المورّد")
    const item = add(add(fields, "label", "الصنف"), "select")
    for (const p of data.products) item.add(new Option(p.sku + " · " + p.name, p.sku))
    item.value = product.sku
    const info = add(fields, "small")
    const qty = input(fields, "الكمية", units, 1)
    const cost = input(fields, "تكلفة الوحدة (ل.س)", "", 1)
    const total = block(fields, "total", "b")
    add(fields, "small", "تُضاف الكمية للمخزون عند تأكيد الاستلام فقط.")
    item.onchange =
      qty.oninput =
      cost.oninput =
        () => {
          const p = bySku(item.value)
          info.textContent = p.name + " · " + p.sku + " · المتاح " + quantity(p)
          total.textContent = "الإجمالي " + money(Number(qty.value) * Number(cost.value))
        }
    item.onchange()
  }
  function receiveForm(b) {
    const p = bySku(b.sku)
    openEditor("أمر شراء #" + b.id, () => ({ action: "receive", id: b.id, state: state.value }), "تأكيد")
    identity(fields, p)
    add(fields, "div", b.supplier + " · " + quantity(p, b.qty) + " · " + money(b.qty * b.cost))
    const state = select(
      add(fields, "label", "الإجراء"),
      "الإجراء",
      { received: "استلام الكمية", cancelled: "إلغاء الشراء" },
      "received",
    )
    const note = block(fields, "total")
    state.onchange = () =>
      (note.textContent =
        state.value === "received"
          ? "الرصيد بعد الاستلام " + quantity(p, p.stock + b.qty)
          : "سيُلغى أمر الشراء دون تغيير المخزون.")
    state.onchange()
  }
  function productForm(p) {
    openEditor(p ? "تعديل المنتج" : "منتج جديد", () => ({
      action: "product",
      edit: Boolean(p),
      name: name.value,
      sku: sku.value.trim(),
      price: price.valueAsNumber,
      unit: unit.value,
      min: min.valueAsNumber,
      stock: stock?.valueAsNumber,
    }))
    const name = input(fields, "اسم المنتج", p?.name)
    const sku = input(fields, "رمز المنتج والمقاس", p?.sku)
    sku.dir = "ltr"
    sku.disabled = Boolean(p)
    const unit = select(
      add(fields, "label", "الوحدة"),
      "الوحدة",
      { قطعة: "قطعة", متر: "متر" },
      p?.unit || "قطعة",
    )
    unit.disabled = Boolean(p)
    const price = input(fields, "سعر الوحدة (ل.س)", p?.price, 1)
    const min = input(fields, "حدّ التنبيه", p?.min ?? 8, 0)
    const stock = p ? null : input(fields, "الرصيد الافتتاحي", 0, 0)
  }
  function adjustForm(p) {
    openEditor(
      "حركة مخزون",
      () => ({
        action: "stock",
        sku: p.sku,
        delta: delta(),
        reason: reason.value,
      }),
      "تسجيل الحركة",
    )
    identity(fields, p)
    add(fields, "small", "المتاح " + quantity(p))
    const type = select(
      add(fields, "label", "نوع الحركة"),
      "نوع الحركة",
      { in: "توريد", out: "صرف", count: "جرد فعلي" },
      "in",
    )
    const qty = input(fields, "الكمية (" + p.unit + ")", 1, 1)
    const reason = input(fields, "السبب أو المرجع", "توريد")
    const result = block(fields, "total", "b")
    function delta() {
      return type.value === "count"
        ? qty.valueAsNumber - p.stock
        : qty.valueAsNumber * (type.value === "out" ? -1 : 1)
    }
    function update() {
      const balance = p.stock + delta()
      qty.min = type.value === "count" ? 0 : 1
      qty.max = type.value === "in" ? 1000000 - p.stock : type.value === "out" ? p.stock : 1000000
      result.textContent = !qty.value
        ? ""
        : balance < 0
          ? "الكمية المطلوبة أكبر من المخزون"
          : balance === p.stock
            ? "الرصيد لم يتغيّر"
            : "الرصيد الجديد " + quantity(p, balance)
      submit.disabled = !qty.validity.valid || balance === p.stock
    }
    type.onchange = () => {
      reason.value = type.selectedOptions[0].text
      qty.value = type.value === "count" ? p.stock : 1
      update()
    }
    qty.oninput = update
    update()
  }
  function orderForm(customer = {}, product, units = 1) {
    const available = data.products.filter((p) => p.stock > 0)
    if (!available.length) {
      openEditor("نفد المخزون")
      add(fields, "div", "سجّل توريداً من صفحة المخزون قبل إنشاء طلب.")
      return
    }
    openEditor(
      "طلب جديد",
      () => ({
        action: "order",
        name: name.value,
        city: city.value,
        lines: lines.map(({ item, qty }) => ({ sku: item.value, qty: qty.valueAsNumber })),
      }),
      "تأكيد الطلب",
    )
    const name = input(fields, "اسم العميل", customer.name)
    const city = input(fields, "المدينة", customer.city)
    const items = add(fields, "div")
    const lines = []
    const plus = button(fields, "إضافة صنف", () => newLine(), "soft")
    const total = block(fields, "total", "b")
    add(fields, "small", "تُخصم الكميات عند تأكيد الطلب.")
    function calculate() {
      let value = 0
      const used = new Map()
      for (const { item, qty } of lines) used.set(item.value, (used.get(item.value) || 0) + Number(qty.value))
      for (const { item, qty, remove, info } of lines) {
        const p = bySku(item.value)
        const over = used.get(p.sku) > p.stock
        qty.max = p.stock
        qty.setCustomValidity(over ? "إجمالي الكمية أكبر من المخزون المتاح" : "")
        remove.hidden = lines.length === 1
        value += p.price * Number(qty.value)
        info.textContent =
          p.sku +
          " · " +
          p.name +
          " · " +
          (over ? "الكمية أكبر من المتاح · " : "") +
          "المتاح " +
          quantity(p) +
          " · " +
          money(p.price) +
          " لكل " +
          p.unit
        info.className = over ? "danger" : ""
      }
      total.textContent = "الإجمالي " + money(value)
      plus.disabled = lines.length >= 40
    }
    function newLine() {
      const row = block(items, "lineitem")
      const item = add(add(row, "label", "الصنف"), "select")
      for (const p of available) item.add(new Option(p.sku + " · " + p.name, p.sku))
      item.value = (available.find((p) => !lines.some((l) => l.item.value === p.sku)) || available[0]).sku
      if (!lines.length && product) item.value = product.sku
      const qty = input(row, "الكمية", lines.length ? 1 : units, 1)
      const remove = button(row, "حذف", () => {
        lines.splice(lines.indexOf(line), 1)
        row.remove()
        calculate()
      })
      const info = add(row, "small")
      const line = { item, qty, remove, info }
      lines.push(line)
      item.onchange = qty.oninput = calculate
      calculate()
    }
    newLine()
  }
  function settings() {
    openEditor("الإعدادات")
    const style = select(
      add(fields, "label", "واجهة الهاتف"),
      "واجهة الهاتف",
      { auto: "تلقائي حسب الجهاز", one: "One UI", material: "Material" },
      ui.get(),
    )
    style.onchange = () => ui.set(style.value)
    add(fields, "h3", "البيانات التجريبية")
    add(
      fields,
      "div",
      "تشمل إعادة الضبط البيانات التجريبية لكل مستخدمي الإدارة. تبقى طلبات الموقع والمحادثات كما هي.",
    )
    button(
      fields,
      "إعادة ضبط البيانات التجريبية",
      () => {
        openEditor("إعادة ضبط البيانات التجريبية؟", () => ({ action: "reset" }), "تأكيد إعادة الضبط")
        add(
          fields,
          "div",
          "ستُحذف التعديلات والطلبات والمنتجات التجريبية وتُستعاد العيّنة الأصلية. لا يمكن التراجع عن هذا الإجراء.",
        )
      },
      "danger",
    )
  }
  $("#settings").onclick = settings
  $("#more").onclick = () => $("#menu").showModal()
  $("#close-menu").onclick = () => $("#menu").close()
  for (const tab of tabs) {
    icon(tab, tab.dataset.page || tab.id)
    if (tab.dataset.page) tab.onclick = () => navigate(tab.dataset.page)
    if (tab.matches('[data-page="purchases"],[data-page="moves"],#orders-tab,#wa-tab,#inbox-tab,#settings')) {
      const shortcut = tab.cloneNode(true)
      shortcut.removeAttribute("id")
      shortcut.removeAttribute("data-page")
      shortcut.onclick = () => {
        $("#menu").close()
        tab.click()
      }
      $("#shortcuts").append(shortcut)
    }
  }
  $("#dismiss").onclick = () => {
    if (!busy) modal.close()
  }
  modal.oncancel = (e) => {
    if (busy) e.preventDefault()
  }
  icon($("#reload"), "reload")
  $("#reload").onclick = async () => {
    $("#reload").disabled = true
    try {
      const latest = await request(undefined, "demo")
      if (latest.rev >= data.rev && !modal.open) {
        data = latest
        if (headings[page]) draw()
        notify("البيانات محدّثة")
      }
    } catch {
      /* request displays errors */
    } finally {
      $("#reload").disabled = false
    }
  }
  query.oninput = scope.onchange = draw
  desk($("#desk"), {
    icon,
    add,
    request,
    labels,
    money,
    navigate,
    entry(action, sku, qty) {
      const product = bySku(sku)
      if (sku && (!product || (action === "order" && !product.stock)))
        return notify("تحقق من الصنف والرصيد أولاً")
      const units = Number.isSafeInteger(qty) && qty > 0 ? qty : 1
      navigate({ order: "sales", product: "stock", buy: "purchases" }[action])
      if (action === "buy") purchaseForm(product, units)
      else if (action === "order") orderForm({}, product, units)
      else productForm()
    },
    update(latest) {
      if (latest.rev >= data.rev) data = latest
      if (headings[page]) draw()
    },
  })
  $("#ask").hidden = false
  $("#ask").onclick = () => navigate("desk")
  navigate("home")
}
