const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Damascus" })
export function shortages(orders, products) {
  const balances = new Map(products.map((p) => [p.sku, p.stock]))
  const demand = new Map()
  for (const o of orders) {
    if (!["received", "preparing"].includes(o.state)) continue
    for (const l of o.details.lines) {
      const sku = l.code + "/" + l.size
      const row = demand.get(sku) ?? { sku, stock: balances.get(sku), units: 0, ids: new Set() }
      row.units += l.units
      row.ids.add(o.id)
      demand.set(sku, row)
    }
  }
  return [...demand.values()].filter((r) => r.stock === undefined || r.stock < r.units)
}
export function breakdown(orders, days, state, group, now = Date.now()) {
  const rows = orders.filter(
    (o) => o.created >= now - days * 86400000 && o.created <= now && (!state || o.state === state),
  )
  const groups = new Map()
  let total = 0,
    paid = 0
  for (const o of rows) {
    const active = o.state !== "cancelled"
    if (active) {
      total += o.total
      if (o.paid) paid += o.total
    }
    const entries =
      group === "product"
        ? o.lines.map((l) => [l.sku ?? l.code + "/" + l.size, l.subtotal ?? l.qty * l.price])
        : [[group === "day" ? day.format(o.created) : o[group], o.total]]
    const seen = new Set()
    for (const [key, value] of entries) {
      const bucket = groups.get(key) ?? { count: 0, value: 0 }
      if (!seen.has(key)) bucket.count++
      seen.add(key)
      if (active) bucket.value += value
      groups.set(key, bucket)
    }
  }
  return { rows, groups, total, paid }
}
const operations = { sale: "بيع في المحل", restock: "إضافة للمخزون", count: "تثبيت رصيد الجرد" }
export function movement(p, action, qty) {
  if (
    !Object.hasOwn(operations, action) ||
    !Number.isSafeInteger(qty) ||
    qty < 0 ||
    qty > 1000000 ||
    (!qty && action !== "count")
  )
    return
  const delta = action === "count" ? qty - p.stock : action === "sale" ? -qty : qty
  if (!delta || p.stock + delta < 0 || p.stock + delta > 1000000) return
  return { action: "stock", sku: p.sku, delta, reason: operations[action] + " · مساعد الإدارة" }
}
export function desk(root, { add, request, labels, money, navigate, update, icon, entry }) {
  const el = (parent, tag, text, cls) => {
    const node = add(parent, tag, text)
    if (cls) node.className = cls
    return node
  }
  function button(parent, text, click, cls = "quiet") {
    const b = el(parent, "button", text, cls)
    b.type = "button"
    b.onclick = click
    return b
  }
  function choice(parent, label, options, value) {
    const select = el(parent, "select")
    select.setAttribute("aria-label", label)
    for (const [key, text] of Object.entries(options)) select.add(new Option(text, key))
    if (Object.hasOwn(options, value)) select.value = value
    return select
  }
  const top = el(root, "div", "", "row")
  el(top, "h1", "مساعد نَوْلة")
  let previous = "",
    pending
  const log = el(root, "div", "", "desk-log")
  function reset() {
    previous = ""
    pending?.remove()
    log.replaceChildren()
  }
  const clear = button(top, "محادثة جديدة", reset)
  const form = el(root, "form", "", "panel")
  const input = el(form, "input")
  input.placeholder = "اسأل عن المتجر أو اكتب ما بعته…"
  input.maxLength = 800
  input.required = true
  input.setAttribute("aria-label", "رسالة للمساعد")
  const send = el(form, "button", "إرسال")
  const shortcuts = el(root, "div", "", "desk-tools")
  const intro = el(root, "div", "", "panel")
  intro.classList.add("desk-intro")
  el(intro, "h2", "ماذا حدث في المحل اليوم؟")
  el(intro, "p", "اختر الصنف لتسجيل بيع، أو اكتب مثلاً «بعت ٢» ثم رمز المنتج والمقاس. راجع الرصيد قبل الحفظ.")
  el(
    intro,
    "small",
    "مخزون الإدارة تجريبي ويستخدمه مساعد التسوّق. طلبات الموقع منفصلة. لا تُدخل بيانات العملاء في الرسائل.",
  )
  function report(parent, plan, data, web) {
    const controls = el(parent, "div", "", "row")
    const days = el(controls, "input")
    days.type = "number"
    days.min = 1
    days.max = 365
    days.value = Number.isInteger(plan.days) ? plan.days : 3
    days.setAttribute("aria-label", "عدد الأيام")
    el(controls, "span", "يوم")
    const group = choice(
      controls,
      "تجميع حسب",
      { day: "حسب اليوم", state: "حسب الحالة", city: "حسب المدينة", product: "حسب المنتج" },
      plan.group,
    )
    const state = choice(controls, "حالة الطلب", { "": "كل الحالات", ...labels }, plan.state)
    const result = el(parent, "div")
    const now = Date.now()
    function draw() {
      result.replaceChildren()
      if (!days.value || !days.validity.valid) return el(result, "p", "اختر من ١ إلى ٣٦٥ يوماً.")
      el(
        result,
        "small",
        "آخر " +
          days.value * 24 +
          " ساعة حتى " +
          new Date(now).toLocaleString("ar-SY", { timeZone: "Asia/Damascus" }) +
          " بتوقيت دمشق · القيم تستثني الملغى",
      )
      for (const [name, list] of [
        ["طلبات الموقع", web],
        ["طلبات الإدارة التجريبية", data?.orders],
      ]) {
        if (!list) continue
        const { rows, groups, total, paid } = breakdown(list, +days.value, state.value, group.value, now)
        el(result, "h3", name + " (" + rows.length + ")")
        if (!rows.length) {
          el(result, "p", "لا توجد طلبات مطابقة")
          continue
        }
        el(result, "b", money(total))
        if (list === data?.orders)
          el(result, "small", "المحصّل " + money(paid) + " · المتبقي " + money(total - paid))
        const max = Math.max(1, ...Array.from(groups.values(), (g) => g.value))
        for (const [key, g] of groups) {
          const row = el(result, "div", "", "desk-line")
          el(row, "bdi", (group.value === "state" ? labels[key] : key) || "غير محدد")
          el(row, "span", g.count + " طلب")
          el(row, "b", money(g.value))
          const meter = el(row, "progress")
          meter.max = max
          meter.value = g.value
          meter.setAttribute("aria-label", "قيمة الطلبات")
        }
        const details = el(result, "details")
        el(details, "summary", "عرض كل الطلبات")
        for (const o of rows) {
          const line = el(details, "div", "", "desk-line")
          el(line, "bdi", "#" + o.id)
          el(line, "span", day.format(o.created) + " · " + labels[o.state])
          el(line, "b", money(o.total))
          el(
            line,
            "small",
            o.lines.map((l) => (l.sku ?? l.code + "/" + l.size) + " × " + (l.qty ?? l.units)).join("، "),
          )
        }
      }
    }
    days.oninput = state.onchange = group.onchange = draw
    draw()
  }
  function stock(parent, plan, data) {
    el(parent, "h2", "مخزون الإدارة · بيانات تجريبية")
    const search = el(parent, "input")
    search.placeholder = "اسم المنتج أو الرمز والمقاس"
    search.setAttribute("aria-label", search.placeholder)
    search.value = typeof plan.query === "string" ? plan.query : ""
    const filter = choice(
      parent,
      "توفر المخزون",
      { all: "كل المنتجات", low: "مخزون منخفض", empty: "نافد" },
      plan.filter,
    )
    const list = el(parent, "div")
    function select(p) {
      list.replaceChildren()
      const title = el(list, "h3", p.name + " · " + p.sku)
      el(list, "p", "الرصيد " + p.stock + " " + p.unit + " · الحد الأدنى " + p.min)
      const controls = el(list, "div", "", "row")
      const action = choice(controls, "نوع الحركة", operations, plan.action)
      const qty = el(controls, "input")
      qty.type = "number"
      qty.placeholder = "الكمية"
      qty.setAttribute("aria-label", "الكمية")
      if (Number.isInteger(plan.qty)) qty.value = plan.qty
      button(controls, "مراجعة الحركة", () => {
        pending?.remove()
        const change = movement(p, action.value, qty.valueAsNumber)
        if (!change) {
          status.textContent = "أدخل كمية صحيحة تغيّر الرصيد دون أن يصبح سالباً."
          return
        }
        status.textContent = ""
        pending = el(list, "div", "", "desk-review")
        el(pending, "b", operations[action.value] + " · " + title.textContent)
        el(
          pending,
          "p",
          "من " +
            p.stock +
            " إلى " +
            (p.stock + change.delta) +
            " " +
            p.unit +
            " · حركة مخزون فقط، بلا طلب أو دفعة.",
        )
        const review = pending
        const confirm = button(
          review,
          "تأكيد وحفظ",
          async () => {
            confirm.disabled = cancel.disabled = true
            try {
              const latest = await request({ ...change, rev: data.rev }, "demo")
              update(latest)
              parent.replaceChildren()
              el(parent, "h2", "حُفظت الحركة · " + p.sku)
              el(parent, "p", "الرصيد بعد الحركة " + (p.stock + change.delta) + " " + p.unit)
              button(parent, "عرض سجل الحركات", () => navigate("moves", "", p.sku))
            } catch {
              review.replaceChildren()
              el(review, "p", "تعذّر تأكيد الحفظ. راجع السجل وحدّث الرصيد قبل المحاولة.")
              button(review, "تحديث الرصيد", () => run("المخزون", { action: "inventory", query: p.sku }))
            }
          },
          "primary",
        )
        const cancel = button(review, "إلغاء", () => review.remove())
        review.scrollIntoView({ block: "nearest" })
      })
      button(controls, "شراء للصنف", () => entry("buy", p.sku, qty.valueAsNumber))
      if (p.stock) button(controls, "إنشاء طلب للصنف", () => entry("order", p.sku, qty.valueAsNumber))
      const status = el(list, "p")
      status.role = "status"
      action.onchange = qty.oninput = () => pending?.remove()
    }
    function draw() {
      list.replaceChildren()
      const q = search.value.trim().toLowerCase()
      const items = data.products.filter(
        (p) =>
          (filter.value === "all" ||
            (filter.value === "empty" ? p.stock === 0 : p.stock > 0 && p.stock <= p.min)) &&
          (p.name + " " + p.sku).toLowerCase().includes(q),
      )
      const exact = items.find((p) => p.sku.toLowerCase() === q)
      if (exact || items.length === 1) return select(exact ?? items[0])
      el(
        list,
        "small",
        items.length ? "اختر الصنف والمقاس · " + items.length : "لا يوجد تطابق. جرّب جزءاً من الاسم.",
      )
      for (const p of items)
        button(list, p.name + " · " + p.sku + " · " + p.stock + " " + p.unit, () => select(p), "desk-item")
    }
    search.oninput = filter.onchange = draw
    draw()
  }
  async function run(message, direct) {
    if (send.disabled || !message.trim()) return
    pending?.remove()
    input.value = ""
    send.disabled = clear.disabled = true
    const turn = el(log, "div", "", "panel")
    el(turn, "h2", message)
    const answer = el(turn, "div", "لحظة من فضلك…")
    answer.role = "status"
    try {
      const plan = direct ?? (await request({ message, previous }, "assistant"))
      previous = message
      answer.replaceChildren()
      if (plan.basic) el(answer, "small", "وضع الأوامر الأساسية")
      if (plan.action === "shortage") {
        const [orders, data] = await Promise.all([request(), request(undefined, "demo")])
        const gaps = shortages(orders, data.products)
        el(answer, "h3", "أصناف تحتاج مراجعة (" + gaps.length + ")")
        el(answer, "p", "مقارنة الطلبات الجديدة وقيد التجهيز في الموقع بالمخزون التجريبي. لا يُحجز أي رصيد.")
        for (const gap of gaps) {
          const row = el(answer, "div", "", "desk-line")
          el(row, "bdi", gap.sku)
          el(
            row,
            "span",
            "المطلوب " +
              gap.units +
              " · " +
              (gap.stock === undefined
                ? "رصيد غير معروف"
                : "المتاح " + gap.stock + " · العجز " + (gap.units - gap.stock)),
          )
          el(row, "small", [...gap.ids].map((id) => "#" + id).join("، "))
          if (gap.stock !== undefined)
            button(row, "مراجعة المخزون", () => run(gap.sku, { action: "inventory", query: gap.sku }))
        }
      } else if (plan.action === "report") {
        const data = plan.source === "web" ? null : await request(undefined, "demo")
        const web =
          plan.source === "shop"
            ? null
            : (await request()).map((o) => ({ ...o.details, id: o.id, state: o.state, created: o.created }))
        report(answer, plan, data, web)
      } else if (["inventory", "sale", "restock", "count"].includes(plan.action)) {
        const data = await request(undefined, "demo")
        update(data)
        stock(answer, plan, data)
      } else if (["order", "product", "buy"].includes(plan.action)) {
        if (plan.action !== "product" && typeof plan.query === "string" && plan.query.trim()) {
          const data = await request(undefined, "demo")
          update(data)
          const match = data.products.find((p) => p.sku.toLowerCase() === plan.query.trim().toLowerCase())
          if (!match || (!match.stock && plan.action === "order")) {
            el(answer, "p", "تحقق من الصنف والمقاس ثم اختر إنشاء طلب أو شراء للصنف.")
            stock(answer, plan, data)
          } else
            button(answer, "فتح النموذج التجريبي · " + match.sku, () =>
              entry(plan.action, match.sku, plan.qty),
            )
        } else button(answer, "فتح نموذج الإدخال التجريبي", () => entry(plan.action))
      } else {
        el(
          answer,
          "p",
          typeof plan.answer === "string"
            ? plan.answer
            : "نفاد المخزون يعني أن رصيد الصنف صفر، وليس حالة طلب. طلب الإدارة يخصم الكمية عند إنشائه ويعيدها عند الإلغاء. طلب الموقع لا يخصم تلقائياً، لذا تحقّق من التوفر قبل التجهيز. الشراء يزيد المخزون عند الاستلام فقط.",
        )
        if (plan.action === "help")
          el(answer, "p", "جرّب «طلبات الموقع آخر يومين» أو اختر إحدى الأدوات أدناه.")
      }
    } catch {
      answer.textContent = "تعذّر تحميل النتيجة. حاول مجدداً."
    } finally {
      send.disabled = clear.disabled = false
      turn.scrollIntoView({ block: "start" })
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    run(input.value)
  }
  for (const [text, action] of [
    ["بيع في المحل", "sale"],
    ["طلبات آخر ٣ أيام", "report"],
    ["عجز طلبات الموقع", "shortage"],
    ["المخزون المنخفض", "inventory"],
    ["طلب جديد", "order"],
    ["شراء جديد", "buy"],
    ["منتج جديد", "product"],
    ["دليل المخزون", "teach"],
  ]) {
    const tool = button(shortcuts, text, () =>
      run(text, { action, filter: action === "inventory" ? "low" : "all" }),
    )
    icon(
      tool,
      {
        sale: "moves",
        report: "sales",
        shortage: "orders",
        inventory: "stock",
        order: "plus",
        buy: "purchases",
        product: "plus",
        teach: "inbox",
      }[action],
    )
  }
}
