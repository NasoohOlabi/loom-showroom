import {
  cuts,
  isMode,
  itemName,
  modeName,
  money,
  photoId,
  sizeText,
  type Mode,
  type Product,
} from "../catalog"
import type { Store } from "../edition"
import { pathFor, productPath } from "../routes"
import {
  draft,
  lineFor,
  lineKey,
  maxCount,
  pack,
  quantityLabel,
  rateLabel,
  readSource,
  total,
  unitCount,
  unpack,
  type Line,
} from "../order"
import { clipboard, get, matches, storage } from "./helpers"

type Options = {
  root: HTMLElement
  store: Store
  thumbs: Record<string, string>
  meeting: boolean
  path: string
  origin: string
}

export function openShop({ root, store, thumbs, meeting, path, origin }: Options) {
  // The studio mounts the real shop in a separate document, including its phone viewport.
  const document = root.ownerDocument
  const host = document.defaultView
  if (!host) throw Error("No window for this page")
  const {
    Element,
    HTMLElement,
    HTMLInputElement,
    HTMLFormElement,
    HTMLDialogElement,
    HTMLSelectElement,
    Option,
    FormData,
    Image,
  } = host
  const lang = root.lang === "en" ? "en" : "ar"
  const ar = lang === "ar"
  const t = (a: string, b: string) => (ar ? a : b)
  const prefix = meeting ? "nawla.preview." : "nawla.shop."
  const local = storage("localStorage", prefix)
  const session = storage("sessionStorage", prefix)
  const pathname = new URL(path, "https://nawla.invalid")
  const at = (route: string) => (meeting ? "#!" : "") + pathFor(lang, route)
  const price = (amount: number) => money(amount, lang)
  const product = (key?: string) => store.products.find((item) => item.code === key)
  const picture = (p: Product) => thumbs[photoId(p)] ?? ""
  const pattern = (p: Product) => {
    const d = store.prints.find((d) => d.id === p.print)
    if (!d) throw Error("Unknown print " + p.print)
    return d
  }
  const name = (p: Product) => itemName(p, pattern(p), lang)
  const $ = <E extends Element = HTMLElement>(s: string) => get<E>(root, s)
  const $$ = <E extends Element = HTMLElement>(s: string) => root.querySelectorAll<E>(s)
  const lifecycle = new AbortController()
  const { signal } = lifecycle
  const orders = $("[data-bag-rows]")
  const note = $<HTMLTextAreaElement>("[name=note]")
  const city = $<HTMLInputElement>("[name=city]")
  const message = $<HTMLTextAreaElement>("[data-draft]")
  const search = $<HTMLInputElement>("[data-site-search]")
  const storedMode = local.read("mode")
  let mode: Mode = isMode(storedMode) ? storedMode : store.edition.mode
  let lines = unpack(store, local.read("order"))
  function readFavourites() {
    const raw = local.read("favourites")
    return new Set(
      store.products.filter((p) => Array.isArray(raw) && raw.includes(p.code)).map((p) => p.code),
    )
  }
  let favourites = readFavourites()
  let noticeTimer: ReturnType<typeof setTimeout> | undefined
  let source = readSource(store, session.read("campaign"))
  if (root.dataset.campaign) {
    source = readSource(store, {
      print: root.dataset.campaign,
      channel: pathname.searchParams.get("via") || "post",
    }) ?? { print: root.dataset.campaign, channel: "post" }
    session.write("campaign", source)
  }
  const viewed = root.dataset.page
  const requestedSize = pathname.searchParams.get("size")
  function updateAddress(write: boolean) {
    if (write && !meeting) history.replaceState(history.state, "", pathname.pathname + pathname.search)
    for (const link of $$("[data-language]")) {
      link.setAttribute("href", (link.getAttribute("href") || "").split("?")[0] + pathname.search)
    }
  }
  updateAddress(false)
  if (requestedSize) {
    const option = Array.from($$<HTMLInputElement>(".size-options input")).find(
      (el) => el.value === requestedSize,
    )
    if (option) option.checked = true
  }
  const filters = {
    query: root.querySelector<HTMLInputElement>("[data-find]"),
    print: root.querySelector<HTMLSelectElement>("[data-pattern]"),
    sort: root.querySelector<HTMLSelectElement>("[data-sort]"),
    cut: root.querySelector<HTMLSelectElement>("[data-cut]"),
  }
  const items = Array.from($$<HTMLElement>("[data-browser] [data-item]"))
  const originalIndex = new Map(items.map((node, i) => [node, i]))
  const queryKeys = { query: "q", print: "print", sort: "sort", cut: "category" }
  for (const [k, el] of Object.entries(filters)) {
    if (!el) continue
    const key = Object.entries(queryKeys).find(([name]) => name === k)?.[1]
    const v = key && pathname.searchParams.get(key)
    if (v && (el instanceof HTMLInputElement || Array.from(el.options).some((o) => o.value === v)))
      el.value = v
  }

  function show(id: string) {
    const dialog = $<HTMLDialogElement>("#" + id)
    if (dialog.open) return
    root.querySelector<HTMLDialogElement>("dialog[open]")?.close()
    dialog.showModal()
    dialog.scrollTop = 0
  }
  function notify(text: string, bag = false) {
    const n = $("#notice")
    const opened = root.querySelector("dialog[open]")
    ;(opened ?? root).append(n)
    get(n, "span").textContent = text
    get(n, "button").hidden = !bag
    n.hidden = false
    clearTimeout(noticeTimer)
    noticeTimer = setTimeout(() => {
      n.hidden = true
    }, 3400)
  }
  async function copy(value: string, input?: HTMLTextAreaElement) {
    if (await clipboard(value)) {
      notify(t("تم النسخ", "Copied"))
    } else {
      input?.focus()
      input?.select()
      notify(
        t(
          "النسخ غير متاح. حدّد النص وانسخه يدوياً.",
          "Clipboard unavailable. Select the text and copy manually.",
        ),
      )
    }
  }
  function indicators() {
    for (const el of $$(".bag-count")) {
      el.hidden = !lines.length
      el.textContent = String(lines.length)
      el.closest("button")?.setAttribute(
        "aria-label",
        t("قائمة الطلب", "Order list") + " (" + lines.length + ")",
      )
    }
    for (const mark of $$(".saved-dot")) mark.hidden = !favourites.size
    for (const button of $$("[data-save]"))
      button.setAttribute("aria-pressed", String(favourites.has(button.dataset.save || "")))
    const summary = root.querySelector("[data-summary]")
    if (summary)
      summary.textContent = lines.length
        ? t("الأصناف ", "Lines ") + lines.length + " · " + price(total(lines))
        : t("لم تُضف أي منتج بعد", "No products added yet")
    for (const badge of $$("[data-added]")) {
      const added = lines.filter((r) => r.code === badge.dataset.added)
      badge.hidden = !added.length
      badge.textContent =
        "✓ " +
        added
          .map(
            (row) =>
              sizeText(row.item.cut, row.size, lang) +
              " · " +
              quantityLabel(row.item, row.mode, row.count, lang),
          )
          .join(" / ")
    }
  }
  function applyFilters(write = false) {
    if (!root.querySelector("[data-browser]")) return
    let visible = 0
    const term = filters.query?.value || ""
    const cut = filters.cut?.value,
      print = filters.print?.value
    for (const node of items) {
      const p = product(node.dataset.item)
      node.hidden =
        !p ||
        (viewed === "saved" && !favourites.has(p.code)) ||
        (!!print && print !== p.print) ||
        (!!cut && cut !== p.cut) ||
        !matches(term, p, pattern(p))
      if (!node.hidden) visible++
    }
    const sorting = filters.sort?.value
    const parent = items[0]?.parentElement
    if (parent) {
      const sorted = items.slice().sort((a, b) => {
        const p = product(a.dataset.item),
          q = product(b.dataset.item)
        if (p && q) {
          if (sorting === "code") return p.code.localeCompare(q.code)
          if (sorting === "low" || sorting === "high")
            return (p.variants[0][mode] - q.variants[0][mode]) * (sorting === "low" ? 1 : -1)
        }
        return (originalIndex.get(a) ?? 0) - (originalIndex.get(b) ?? 0)
      })
      sorted.forEach((node, i) => {
        if (parent.children[i] !== node) parent.insertBefore(node, parent.children[i] ?? null)
      })
    }
    $("[data-no-results]").hidden = visible > 0
    const label = root.querySelector("[data-results]")
    if (label) label.textContent = t("النتائج ", "Results ") + visible
    if (!filters.query) return
    for (const [field, el] of Object.entries(filters)) {
      const key = Object.entries(queryKeys).find(([n]) => n === field)?.[1]
      if (!key || !el) continue
      if (el.value && el.value !== "default") pathname.searchParams.set(key, el.value)
      else pathname.searchParams.delete(key)
    }
    updateAddress(write)
  }
  function setMode(next: Mode, remember = false) {
    mode = next
    root.dataset.tier = mode
    if (remember) local.write("mode", mode)
    for (const b of $$("[data-mode]")) b.setAttribute("aria-pressed", String(b.dataset.mode === mode))
    for (const f of $$<HTMLFormElement>("form[data-buy]")) {
      if (remember) get<HTMLInputElement>(f, "[name=count]").value = "1"
      updateForm(f)
    }
    applyFilters()
  }
  function getSelection(form: HTMLFormElement) {
    const fields = new FormData(form)
    return lineFor(store, {
      code: form.dataset.buy,
      size: fields.get("size"),
      count: Number(fields.get("count")),
      mode,
    })
  }
  function updateForm(form: HTMLFormElement) {
    const p = product(form.dataset.buy)
    if (!p) return
    const row = getSelection(form)
    const error = get(form, "[data-buy-error]")
    error.hidden = true
    const qty = get(form, "[data-quantity]")
    const cost = form.querySelector("[data-cost]")
    if (!row) {
      qty.textContent = t("أدخل عدداً من 1 إلى 999", "Enter 1–999")
      if (cost) cost.textContent = ""
      return
    }
    const { variant: v } = row
    for (const b of form.querySelectorAll<HTMLElement>("[data-rate]")) {
      if (isMode(b.dataset.rate)) b.textContent = price(v[b.dataset.rate])
    }
    get(form, "[data-unit]").textContent = rateLabel(p, v, mode, lang)
    get(form, "[data-unit-price]").textContent = price(unitCount(p, mode, 1) * v[mode])
    qty.textContent = form.classList.contains("buy-slim")
      ? price(row.subtotal)
      : quantityLabel(p, mode, row.count, lang)
    if (cost) cost.textContent = price(row.subtotal)
    setSteps(form, row.count)
  }
  function setSteps(parent: Element, value: number) {
    get<HTMLButtonElement>(parent, '[data-action="minus"]').disabled = value <= 1
    get<HTMLButtonElement>(parent, '[data-action="plus"]').disabled = value >= maxCount
  }
  function save() {
    local.write("order", pack(lines))
    indicators()
  }
  function submit(form: HTMLFormElement) {
    const row = getSelection(form)
    if (!row) {
      form.reportValidity()
      return
    }
    const key = lineKey(row)
    const previous = lines.find((r) => lineKey(r) === key)
    const combined = lineFor(store, { ...row, count: (previous?.count || 0) + row.count })
    if (!combined) {
      const err = get(form, "[data-buy-error]")
      err.textContent = t(
        "الحد الأعلى لكل قياس 999 بما فيه الكمية المضافة سابقاً.",
        "A size can have up to 999 including earlier selections.",
      )
      err.hidden = false
      return
    }
    if (previous) lines = lines.map((r) => (lineKey(r) === key ? combined : r))
    else lines.push(combined)
    save()
    get<HTMLInputElement>(form, "[name=count]").value = "1"
    updateForm(form)
    if (viewed === "order") notify(t("أُضيف ", "Added ") + row.code, true)
    else {
      drawBag()
      show("bag")
    }
  }
  function quick(p: Product) {
    const form = $<HTMLFormElement>("#quick form")
    form.dataset.buy = p.code
    $<HTMLAnchorElement>("[data-quick-link]").href = at(productPath(p))
    $<HTMLImageElement>("[data-quick-img]").src = picture(p)
    $("[data-quick-name]").textContent = name(p)
    $("[data-quick-code]").textContent = p.code
    $("[data-quick-dimension]").textContent = cuts[p.cut].option[lang]
    const select = get<HTMLSelectElement>(form, "select")
    select.replaceChildren(...p.variants.map((v) => new Option(sizeText(p.cut, v.size, lang), v.size)))
    get<HTMLInputElement>(form, "[name=count]").value = "1"
    updateForm(form)
    show("quick")
  }
  function drawLine(node: HTMLElement, row: Line) {
    get(node, "[data-line-total]").textContent = price(row.subtotal)
    get(node, "[data-line-math]").textContent =
      quantityLabel(row.item, row.mode, row.count, lang) +
      " · " +
      price(row.variant[row.mode]) +
      " / " +
      cuts[row.item.cut].single[lang]
    get<HTMLInputElement>(node, "[name=count]").value = String(row.count)
    setSteps(node, row.count)
  }
  function drawBag() {
    if (lines.length) $("[data-receipt]").hidden = true
    $("[data-blank]").hidden = !!lines.length || !$("[data-receipt]").hidden
    $("[data-filled]").hidden = !lines.length
    $("[data-total]").textContent = price(total(lines))
    orders.replaceChildren()
    const tmpl = $<HTMLTemplateElement>("#row")
    for (const row of lines) {
      const fragment = document.importNode(tmpl.content, true)
      const node = get(fragment, ".order-row")
      node.dataset.line = lineKey(row)
      const link = get<HTMLAnchorElement>(node, "a")
      link.href = at(productPath(row.item)) + "?size=" + encodeURIComponent(row.size)
      link.setAttribute("aria-label", name(row.item) + " · " + sizeText(row.item.cut, row.size, lang))
      get<HTMLImageElement>(node, "img").src = picture(row.item)
      get(node, "[data-line-title]").textContent = name(row.item)
      get(node, "[data-line-code]").textContent = row.code
      get(node, "[data-line-size]").textContent = sizeText(row.item.cut, row.size, lang)
      get(node, "[data-line-mode]").textContent = modeName[row.mode][lang]
      get(node, "button").setAttribute("aria-label", t("حذف ", "Remove ") + name(row.item) + " " + row.size)
      drawLine(node, row)
      orders.append(fragment)
    }
  }
  function changeCount(node: HTMLElement, input: HTMLInputElement) {
    const old = lines.find((r) => lineKey(r) === node.dataset.line)
    if (!old) return
    const fresh = lineFor(store, { ...old, count: input.valueAsNumber })
    if (fresh) {
      lines = lines.map((r) => (r === old ? fresh : r))
      save()
      $("[data-total]").textContent = price(total(lines))
    } else {
      notify(t("أدخل عدداً صحيحاً من 1 إلى 999", "Enter a whole number from 1 to 999"))
    }
    drawLine(node, fresh || old)
  }
  async function checkout(form: HTMLFormElement) {
    // Both the hosted and file-based studios are rehearsals, even on the production domain.
    if (meeting) return preview()
    const button = $<HTMLButtonElement>('[form="checkout"]')
    if (button.disabled || !lines.length) return
    const error = $("[data-order-error]")
    const data = new FormData(form)
    const phone = String(data.get("phone")).replace(/[ ()-]/g, "")
    const name = String(data.get("customer")).trim()
    error.hidden = true
    if (!name || !/^\+?[0-9٠-٩]{7,15}$/.test(phone)) {
      error.textContent = t("أدخل اسماً ورقم هاتف صحيحاً", "Enter a name and a valid phone number")
      error.hidden = false
      return
    }
    button.disabled = true
    const items = pack(lines)
    try {
      const response = await fetch(
        location.hostname === "nawla.up.railway.app"
          ? "https://nawla-chat-production.up.railway.app/api/orders"
          : "/api/orders",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, phone, city: city.value, note: note.value, items }),
          signal: AbortSignal.timeout(20000),
        },
      )
      if (response.status !== 201) throw Error()
      const { id, code, whatsapp } = await response.json()
      const receipt = $("[data-receipt]")
      receipt.textContent =
        t("استلمنا طلبك رقم ", "Order received #") +
        id +
        t(" · احتفظ برمز التتبع للمحادثة ", " · Save this code to track in chat ") +
        code
      if (/^[1-9]\d{6,14}$/.test(whatsapp)) {
        const link = document.createElement("a")
        link.className = "primary"
        link.textContent = t("تابع طلبك عبر واتساب", "Track on WhatsApp")
        link.target = "_blank"
        link.rel = "noopener noreferrer"
        link.href =
          "https://wa.me/" +
          whatsapp +
          "?text=" +
          encodeURIComponent(t("ما حالة طلبي رقم " + id + "؟", "What is the status of order #" + id + "?"))
        receipt.append(link)
      }
      receipt.hidden = false
      if (JSON.stringify(items) === JSON.stringify(pack(lines))) {
        lines = []
        save()
        drawBag()
        $("[data-blank]").hidden = true
        form.reset()
      }
      receipt.scrollIntoView()
    } catch {
      error.textContent = t(
        "تعذّر تأكيد الطلب. يمكنك نسخ رسالة واتساب.",
        "Could not confirm your order. You can copy the WhatsApp draft.",
      )
      error.hidden = false
    } finally {
      button.disabled = false
    }
  }
  function preview() {
    if (!lines.length) return
    const cityName = city.value.trim()
    message.value = draft(store, lines, lang, { city: cityName, note: note.value }, source)
    const codes = [...new Set(lines.map((r) => r.code))].join("، ")
    $("[data-answer]").textContent = ar
      ? "أهلاً وسهلاً! وصلنا استفسارك عن " +
        codes +
        ". رح نتأكد من النقشات والكميات ونرجعلك بالسعر وموعد التجهيز. " +
        (cityName ? "منحسب كمان أجرة الشحن إلى " + cityName + "." : "لأي مدينة بدك الشحن؟")
      : "Thanks for asking about " +
        codes.replaceAll("،", ",") +
        ". We'll check the prints and quantities, then confirm pricing and lead time. " +
        (cityName
          ? "We'll include the delivery cost to " + cityName + "."
          : "Which city should we quote delivery to?")
    show("review")
  }
  function searchProducts() {
    const matchesNow = store.products.filter((p) => matches(search.value, p, pattern(p)))
    $("[data-search-status]").textContent = matchesNow.length
      ? t("النتائج ", "Results ") + matchesNow.length
      : t("لا توجد نتائج. جرّب اسماً آخر.", "No results. Try a different name.")
    $("[data-search-results]").replaceChildren(
      ...matchesNow.map((p) => {
        const link = document.createElement("a")
        link.href = at(productPath(p))
        const img = new Image(50, 60)
        img.alt = ""
        img.loading = "lazy"
        img.src = picture(p)
        const text = document.createElement("span")
        text.textContent = name(p)
        const sku = document.createElement("bdi")
        sku.textContent = p.code
        link.append(img, text, sku)
        return link
      }),
    )
  }
  function doAction(key: string, el: HTMLElement) {
    const node = el.closest<HTMLElement>("[data-line]")
    switch (key) {
      case "search":
        searchProducts()
        show("search")
        search.focus()
        break
      case "menu":
        show("menu")
        break
      case "bag":
        drawBag()
        show("bag")
        break
      case "preview":
        preview()
        break
      case "choose": {
        const rates = $(".details .rate-choice")
        rates.scrollIntoView({
          block: "start",
          behavior: host?.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        })
        get<HTMLButtonElement>(rates, "[aria-pressed=true]").focus({ preventScroll: true })
        break
      }
      case "copy-draft":
        void copy(message.value, message)
        break
      case "copy-reply":
        void copy($("[data-answer]").textContent || "")
        break
      case "copy-link":
        if (meeting && (!origin || !root.hasAttribute("data-published")))
          notify(
            t(
              "هذه نسخة محلية. احفظ التغييرات للنشر أولاً.",
              "Local preview. Save these changes for publication first.",
            ),
          )
        else void copy(origin + pathname.pathname + pathname.search)
        break
      case "chat":
        show("chat")
        fitChat()
        if (window.matchMedia("(pointer: fine)").matches) $<HTMLInputElement>("#chat input").focus()
        break
      case "close":
        el.closest("dialog")?.close()
        break
      case "remove": {
        const next = node?.nextElementSibling || node?.previousElementSibling
        const adjacent = next instanceof HTMLElement ? next.dataset.line : null
        lines = lines.filter((r) => lineKey(r) !== node?.dataset.line)
        save()
        drawBag()
        const after = Array.from($$<HTMLElement>("[data-line]")).find((n) => n.dataset.line === adjacent)
        ;(after?.querySelector("button") ?? $<HTMLButtonElement>("#bag [data-action=close]")).focus()
        break
      }
      case "plus":
      case "minus": {
        const field = get<HTMLInputElement>(el.parentElement ?? root, "input")
        field.value = String(
          Math.max(1, Math.min(maxCount, (field.valueAsNumber || 0) + (key === "plus" ? 1 : -1))),
        )
        if (node) changeCount(node, field)
        else if (field.form) updateForm(field.form)
        break
      }
      case "zoom": {
        const zoom = $("[data-full-photo]")
        zoom.replaceChildren($(".open-photo picture").cloneNode(true))
        const source = zoom.querySelector("source")
        if (source) {
          if (source.dataset.full) source.srcset = source.dataset.full
          source.sizes = "100vw"
        }
        show("zoom")
        break
      }
      case "reset-filters":
        for (const el of Object.values(filters)) {
          if (el instanceof HTMLInputElement) el.value = ""
          else if (el) el.selectedIndex = 0
        }
        applyFilters(true)
        filters.query?.focus()
        break
      case "print":
        document.defaultView?.print()
        break
    }
  }
  root.addEventListener(
    "click",
    (e) => {
      if (!(e.target instanceof Element)) return
      const el = e.target.closest<HTMLElement>("button")
      if (el) {
        if (isMode(el.dataset.mode) && el.dataset.mode !== mode) setMode(el.dataset.mode, true)
        if (el.dataset.save) {
          const code = el.dataset.save
          if (favourites.has(code)) favourites.delete(code)
          else favourites.add(code)
          local.write("favourites", [...favourites])
          indicators()
          if (viewed === "saved") applyFilters()
          notify(
            favourites.has(code)
              ? t("حُفظ في المفضّلة", "Saved to favourites")
              : t("أُزيل من المفضّلة", "Removed from favourites"),
          )
        }
        if (el.dataset.quick) {
          const p = product(el.dataset.quick)
          if (p) quick(p)
        }
        if (el.dataset.action) doAction(el.dataset.action, el)
      } else if (e.target instanceof HTMLDialogElement) {
        const box = e.target.getBoundingClientRect()
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
          e.target.close()
      }
    },
    { signal },
  )
  root.addEventListener(
    "submit",
    (e) => {
      if (e.target instanceof HTMLFormElement) {
        e.preventDefault()
        if (e.target.dataset.buy) submit(e.target)
        if (e.target.hasAttribute("data-contact")) void checkout(e.target)
      }
    },
    { signal },
  )
  root.addEventListener(
    "input",
    (e) => {
      const el = e.target
      if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement)) return
      if (el.form?.dataset.buy) {
        updateForm(el.form)
        if (el.name === "size" && el.closest(".size-options")) {
          pathname.searchParams.set("size", el.value)
          updateAddress(true)
        }
      }
      if (el === search) searchProducts()
      if (el.closest(".filters")) applyFilters(true)
    },
    { signal },
  )
  root.addEventListener(
    "change",
    (e) => {
      const el = e.target
      if (!(el instanceof HTMLInputElement)) return
      const node = el.closest<HTMLElement>("[data-line]")
      if (node) changeCount(node, el)
    },
    { signal },
  )
  function sync() {
    lines = unpack(store, local.read("order"))
    favourites = readFavourites()
    const remembered = local.read("mode")
    source = readSource(store, session.read("campaign"))
    setMode(isMode(remembered) ? remembered : mode)
    indicators()
    if ($<HTMLDialogElement>("#bag").open) drawBag()
    if ($<HTMLDialogElement>("#review").open) {
      drawBag()
      show("bag")
    }
  }
  window.addEventListener(
    "pageshow",
    (e) => {
      if (e.persisted) sync()
    },
    { signal },
  )
  window.addEventListener(
    "storage",
    (e) => {
      if (!e.key || e.key.startsWith(prefix)) sync()
    },
    { signal },
  )
  setMode(mode)
  indicators()
  // A phone keyboard can shrink the visible area without changing the layout viewport.
  const viewport = host.visualViewport
  function fitChat() {
    const dialog = $<HTMLDialogElement>("#chat")
    if (!viewport || !dialog.open || viewport.scale !== 1) return
    const log = $("[data-chat-log]")
    const atBottom = log.scrollHeight - log.clientHeight - log.scrollTop < 2
    dialog.style.setProperty("--view-height", viewport.height + "px")
    dialog.style.setProperty("--view-top", viewport.offsetTop + "px")
    if (atBottom) log.scrollTop = log.scrollHeight
  }
  const chatForm = root.querySelector<HTMLFormElement>("[data-chat]")
  if (chatForm) {
    viewport?.addEventListener("resize", fitChat, { signal })
    viewport?.addEventListener("scroll", fitChat, { signal })
    const input = get<HTMLInputElement>(chatForm, "input")
    const button = get<HTMLButtonElement>(chatForm, "button")
    const log = $("[data-chat-log]")
    const welcome = $(".chat-welcome")
    const history: string[] = []
    function bubble(text: string, customer = false) {
      welcome.hidden = true
      log.hidden = false
      const message = document.createElement("div")
      message.className = customer ? "customer" : "assistant"
      const p = document.createElement("p")
      p.dir = "auto"
      p.textContent = text
      message.append(p)
      log.append(message)
      log.scrollTop = log.scrollHeight
      return p
    }
    for (const shortcut of $$<HTMLButtonElement>(".chat-welcome button")) {
      shortcut.addEventListener(
        "click",
        () => {
          const label = shortcut.textContent.trim()
          const prompt = shortcut.dataset.prompt!
          bubble(label, true)
          bubble(prompt)
          history.push(label, prompt)
          input.focus()
        },
        { signal },
      )
    }
    input.addEventListener(
      "input",
      () => {
        input.dir = input.value ? "auto" : root.dir
      },
      { signal },
    )
    chatForm.addEventListener(
      "submit",
      async (e) => {
        e.preventDefault()
        const message = input.value.trim()
        if (!message || button.disabled) return
        input.value = ""
        input.dir = root.dir
        button.disabled = true
        input.focus()
        const privateCode = /NW-[a-f0-9]{32}/i.test(message)
        bubble(privateCode ? t("تتبّع الطلب", "Track order") : message, true)
        const reply = bubble(t("لحظة…", "One moment…"))
        reply.className = "pending"
        try {
          const res = await fetch(
            location.hostname === "nawla.up.railway.app"
              ? "https://nawla-chat-production.up.railway.app/api/chat"
              : "/api/chat",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ lang, mode, message, history: history.slice(-6) }),
              signal: AbortSignal.timeout(35000),
            },
          )
          if (res.status === 429) {
            reply.textContent = t("بلغت حد المحادثة. حاول لاحقاً.", "Chat limit reached. Try again later.")
            return
          }
          if (!res.ok) throw Error()
          const data = await res.json()
          const states = new Map([
            ["received", t("تم الاستلام", "Received")],
            ["preparing", t("قيد التجهيز", "Preparing")],
            ["shipped", t("تم الشحن", "Shipped")],
            ["delivered", t("تم التسليم", "Delivered")],
            ["cancelled", t("ملغى", "Cancelled")],
          ])
          if (data.state) {
            reply.textContent =
              states.get(data.state) ?? t("تحقق من رمز التتبع.", "Check your tracking code.")
            return
          }
          const answer = data.action === "track" ? get(welcome, "[data-track]").dataset.prompt! : data.reply
          reply.textContent = answer
          if (!privateCode) history.push(message, answer.slice(0, 600))
          if (data.action === "add") {
            const row = lineFor(store, data)
            if (!row || row.mode !== mode) {
              reply.textContent = t("حدّد الرمز والقياس والكمية.", "Please specify code, size and quantity.")
              return
            }
            const template = $<HTMLTemplateElement>("#chat-item")
            const item = template.content.firstElementChild!.cloneNode(true) as HTMLElement
            get<HTMLImageElement>(item, "img").src = picture(row.item)
            get(item, "strong").textContent = name(row.item)
            get(item, "[data-code]").textContent = row.code
            get(item, "small span").textContent = [
              sizeText(row.item.cut, row.size, lang),
              modeName[row.mode][lang],
              quantityLabel(row.item, row.mode, row.count, lang),
            ].join(" · ")
            get(item, "[data-subtotal]").textContent = price(row.subtotal)
            const add = get<HTMLButtonElement>(item, "button")
            add.onclick = () => {
              const old = lines.find((r) => lineKey(r) === lineKey(row))
              const combined = lineFor(store, { ...row, count: row.count + (old?.count ?? 0) })
              if (!combined || mode !== row.mode) {
                bubble(t("تحقق من الكمية ونمط الشراء.", "Check quantity and buying mode."))
                return
              }
              if (old) lines = lines.map((r) => (r === old ? combined : r))
              else lines.push(combined)
              save()
              add.remove()
              bubble(t("تمت الإضافة ", "Added ") + row.code)
              drawBag()
              show("bag")
            }
            reply.after(item)
          }
        } catch {
          reply.textContent = t("المحادثة غير متاحة حالياً.", "Chat is currently unavailable.")
        } finally {
          reply.className = ""
          button.disabled = false
          log.scrollTop = log.scrollHeight
        }
      },
      { signal },
    )
  }
  root.classList.add("ready")
  return () => {
    lifecycle.abort()
    clearTimeout(noticeTimer)
  }
}
