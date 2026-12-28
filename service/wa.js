// Practice sessions never call the service or share identifiers with live contacts.
function practice() {
  const examples = [
    [
      "ريم علي",
      false,
      [
        "مرحباً، هل قماش الياسمين متوفر؟",
        "أهلاً ريم، متوفر بعرض 150 و240 سم. أي عرض يناسبك؟",
        "أحتاج خمسة أمتار بعرض 240 سم، هل توصلون إلى حمص؟",
      ],
    ],
    [
      "سارة خالد",
      false,
      ["بدي شراشف سرير بنقشة الزيتون", "متوفرة بثلاثة مقاسات. هل يناسبك مقاس 160 × 200 سم؟"],
    ],
    ["عمر سامي", true, ["هل تم شحن طلبي؟", "سأراجع طلبك مع قسم الشحن وأعود إليك.", "شكراً، بانتظارك."]],
    ["نور هلال", false, ["كم سعر متر قماش الرمان؟", "بعرض 150 سم سعر المتر 340 ل.س."]],
    ["ليلى عمر", true, ["أريد تغيير المقاس قبل الشحن", "أكيد، ما المقاس الذي تفضّلينه؟"]],
  ]
  const chats = examples.map(([name, human, lines], index) => {
    const history = lines.map((text, i) => ({
      text,
      role: i % 2 ? (human ? "staff" : "assistant") : "customer",
      time: Date.now() - (index * 14 + lines.length - i) * 60000,
    }))
    return { name, human, id: index + 1, history }
  })
  return ({ action, text, id }) => {
    const row = chats.find((c) => c.id === id)
    if (row && action !== "view") {
      row.human = action !== "resume"
      if (action === "reply") row.history.push({ role: "staff", text, time: Date.now() })
    }
    for (const c of chats) {
      const { time, role, text } = c.history.at(-1)
      Object.assign(c, { time, role, last: text })
    }
    return {
      automatic: true,
      chats: chats.sort((a, b) => b.time - a.time),
      selected: id,
      messages: row?.history,
    }
  }
}

export function whatsapp($, add, request, time) {
  const root = $("#wa"),
    setup = $("#wa-setup"),
    workspace = $("#wa-workspace"),
    room = $("#wa-room")
  const input = $("#wa-text"),
    feed = $("#wa-log"),
    list = $("#wa-contacts"),
    filter = $("#wa-filter"),
    search = $("#wa-search")
  const sample = $("#wa-sample"),
    toggle = $("#wa-take"),
    auto = $("#wa-auto"),
    config = $("#wa-config")
  const drafts = new Map(),
    simulate = practice()
  let data,
    selected,
    preview = false,
    busy = false,
    sequence = 0,
    expanded = false,
    lastFeed = "",
    failure = ""
  const key = () => (preview ? "demo" : data?.number) + "/" + selected
  const name = (c) => c.name || "+" + c.phone
  const team = (c) => c.human || !data.automatic
  const waiting = (c) => c.role === "customer" && !c.thinking && !c.sending
  const mode = (c) =>
    c.sending ? "جارٍ الإرسال…" : c.thinking ? "المساعد يكتب…" : team(c) ? "الفريق" : "المساعد"
  function choose(id) {
    failure = $("#wa-error").textContent = ""
    if (selected) drafts.set(key(), input.value)
    selected = id
    input.value = drafts.get(key()) || ""
    lastFeed = ""
    room.hidden = true
    workspace.classList.remove("reading")
    root.insertBefore($("#wa-error"), workspace)
  }
  function contacts() {
    const focused = document.activeElement?.dataset.contact
    list.replaceChildren()
    const rows = data.chats.filter((c) => {
      const match =
        filter.value === "all" ||
        (filter.value === "waiting" ? waiting(c) : team(c) === (filter.value === "team"))
      return match && (name(c) + " " + c.last).toLowerCase().includes(search.value.trim().toLowerCase())
    })
    $("#wa-count").textContent = rows.length
    for (const c of rows) {
      const button = add(list, "button")
      button.dataset.contact = c.id
      button.setAttribute("aria-current", String(c.id === selected))
      const avatar = add(button, "span", c.name ? c.name[0] : c.phone.slice(-2))
      avatar.className = "wa-avatar"
      const body = add(button, "span")
      add(body, "bdi", name(c)).dir = "auto"
      add(body, "small", c.last).dir = "auto"
      const meta = add(body, "span")
      add(meta, "small", mode(c))
      if (waiting(c)) add(meta, "b", "بانتظار الرد")
      else
        add(
          meta,
          "small",
          new Date(c.time).toLocaleTimeString("ar-SY", { hour: "numeric", minute: "2-digit" }),
        )
      button.onclick = () => {
        if (busy) return
        choose(c.id)
        sync()
      }
      if (button.dataset.contact === focused) button.focus({ preventScroll: true })
    }
    if (!rows.length)
      add(
        list,
        "p",
        data.chats.length ? "لا توجد محادثة مطابقة." : "ستظهر هنا المحادثات النصية الجديدة من واتساب.",
      )
  }
  function render() {
    const connected = !!data.number
    const status = $("#wa-status")
    status.textContent = preview
      ? "تجربة دون إرسال"
      : connected
        ? data.automatic
          ? "متصل · المساعد يعمل"
          : "متصل · الرد اليدوي"
        : data.qr
          ? "بانتظار الربط"
          : data.enabled
            ? "جارٍ الاتصال"
            : "غير مفعّل"
    status.classList.toggle("live", connected)
    config.hidden = preview
    config.disabled = !connected
    sample.textContent = preview ? "العودة إلى واتساب" : "تجربة المحادثات"
    sample.setAttribute("aria-pressed", String(preview))
    setup.hidden = preview || (connected && !expanded)
    config.setAttribute("aria-expanded", String(!setup.hidden))
    const img = $("#wa-setup img")
    img.hidden = !data.qr
    if (data.qr) img.src = "data:image/svg+xml;base64," + data.qr
    else img.removeAttribute("src")
    $("#wa-device").textContent = connected ? "هاتف المتجر ‎+" + data.number : "ربط هاتف المتجر"
    $("#wa-help").textContent = connected
      ? "يتحكم هذا الخيار بالردود التلقائية على الرسائل الجديدة. تبقى المحادثات التي تسلّمها الفريق يدوية حتى استئناف المساعد. لفصل الهاتف، أزل الجهاز من واتساب."
      : data.enabled
        ? "افتح واتساب على هاتف المتجر، ثم اختر الأجهزة المرتبطة ← ربط جهاز. امسح الرمز هنا ولا تشاركه مع أحد. يتجدّد الرمز تلقائياً."
        : "خدمة واتساب متوقفة. فعّل عامل واتساب على الخادم لربط الهاتف، أو جرّب المحادثات الآن."
    auto.hidden = !connected
    auto.textContent = data.automatic ? "إيقاف الردود التلقائية" : "تشغيل الردود التلقائية"
    workspace.hidden = !preview && !connected
    contacts()
    const row = data.chats.find((c) => c.id === selected)
    room.hidden = !row || data.selected !== selected
    workspace.classList.toggle("reading", !room.hidden)
    $("#wa-empty").hidden = !room.hidden
    if (room.hidden) return
    room.insertBefore($("#wa-error"), $("#wa-compose"))
    $("#wa-name").textContent = name(row)
    $("#wa-mode").textContent = mode(row)
    toggle.textContent = row.human ? "استئناف المساعد" : "تسلّم المحادثة"
    toggle.disabled = busy || row.sending || !data.automatic
    input.disabled = $("#wa-send").disabled = busy || !!row.sending
    $("#wa-send").textContent = preview ? "إرسال تجريبي" : "إرسال"
    $("#wa-hint").textContent = preview
      ? "تجربة محلية فقط. لن تصل الرسائل إلى أي هاتف."
      : team(row)
        ? "أنت تردّ الآن عبر واتساب المتجر."
        : "إرسال ردّ يوقف المساعد لهذه المحادثة فقط."
    const signature = JSON.stringify(data.messages)
    if (lastFeed !== signature) {
      const bottom = !lastFeed || feed.scrollHeight - feed.scrollTop - feed.clientHeight < 48
      lastFeed = signature
      feed.replaceChildren()
      if (data.messages.length === 100) add(feed, "small", "آخر 100 رسالة")
      for (const m of data.messages) {
        const bubble = add(feed, "div")
        bubble.dataset.role = m.role
        add(
          bubble,
          "small",
          { customer: "العميل", assistant: "المساعد", staff: "الفريق" }[m.role] + " · " + time(m.time),
        )
        add(bubble, "p", m.text).dir = "auto"
      }
      if (bottom) feed.scrollTop = feed.scrollHeight
    }
  }
  async function sync(action = "view", extra = {}) {
    if (busy || root.hidden) return
    const token = ++sequence
    const write = action !== "view"
    if (write) {
      busy = true
      failure = ""
      for (const el of [sample, auto, toggle, input, $("#wa-send"), $("#wa-back")]) el.disabled = true
    }
    const row = data?.chats.find((c) => c.id === selected)
    const body = {
      action,
      id: selected,
      account: data?.number,
      revision: action === "automation" ? data.revision : row?.revision,
      ...extra,
    }
    let updated = false
    try {
      const latest = preview ? simulate(body) : await request(body, "whatsapp")
      if (token !== sequence) return
      updated = true
      if (action === "reply") {
        drafts.delete(key())
        input.value = ""
        lastFeed = ""
      }
      if (data?.number !== latest.number) choose(undefined)
      data = latest
      if (failure) $("#wa-error").textContent = failure
    } catch (error) {
      if (token !== sequence) return
      if (write)
        failure =
          error.message === "409"
            ? "تغيّرت المحادثة. راجع آخر الرسائل قبل إعادة المحاولة."
            : $("#wa-error").textContent
      if (!write) {
        $("#wa-status").textContent = "تعذّر تحديث الاتصال"
        $("#wa-setup img").hidden = true
      }
    } finally {
      if (write) {
        busy = false
        for (const el of [sample, auto, $("#wa-back")]) el.disabled = false
      }
      if (token === sequence && data && (updated || write)) render()
    }
    if (write && failure) void sync()
  }
  sample.onclick = () => {
    choose(undefined)
    preview = !preview
    data = undefined
    failure = $("#wa-error").textContent = search.value = ""
    filter.value = "all"
    workspace.hidden = setup.hidden = true
    $("#wa-status").textContent = "جارٍ الاتصال"
    if (preview) selected = 1
    sync()
  }
  config.onclick = () => {
    if (!data) return
    expanded = !expanded
    render()
  }
  $("#wa-check").onclick = () => sync()
  auto.onclick = () => sync("automation", { automatic: !data.automatic })
  toggle.onclick = () => sync(data.chats.find((c) => c.id === selected).human ? "resume" : "pause")
  $("#wa-back").onclick = () => {
    choose(undefined)
    sync()
  }
  filter.onchange = search.oninput = () => {
    if (data) contacts()
  }
  $("#wa-compose").onsubmit = (e) => {
    e.preventDefault()
    if (input.value.trim()) sync("reply", { text: input.value.trim() })
  }
  setInterval(() => {
    if (!document.hidden && !root.hidden && !preview) sync()
  }, 4000)
  return (visible) => {
    root.hidden = !visible
    if (visible) sync()
    else if (!busy) sequence++
  }
}
