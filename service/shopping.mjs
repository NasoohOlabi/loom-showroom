const cuts = {
  roll: { en: "fabric", ar: "قماش", pattern: /\b(?:fabric|cloth|textiles?)\b|قماش|أقمشة/ },
  bed: { en: "sheet set", ar: "طقم شراشف", pattern: /\b(?:sheets?|bedding|bed linen)\b|شراشف|شرشف|ملاية/ },
  table: { en: "tablecloth", ar: "مفرش طاولة", pattern: /\btable\s*cloths?\b|مفرش|مفارش/ },
  set: {
    en: "homewear",
    ar: "لباس منزلي",
    pattern: /\b(?:home\s*wear|loungewear|pyjamas|pajamas)\b|لباس منزلي|طقم منزلي|بيجام/,
  },
}

function normalize(text) {
  return text
    .toLowerCase()
    .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .replace(/[ـ\u064b-\u065f]/g, "")
    .replace(/(\d)\s*[x×*]\s*(\d)/g, "$1×$2")
    .replace(/’/g, "'")
}
const money = (value, lang) => value.toLocaleString("en-US") + (lang === "ar" ? " ل.س" : " SYP")
const maxCount = 999

const quantityPattern =
  /(?<![\d.,-])(\d+)\s*(metres?|meters?|items?|packs?|rolls?|pieces?|متر|أمتار|قطع|عبوات|رولات)(?![a-z])/
const words = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }
function quantities(text) {
  return text.replace(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten)\b(?=\s+(?:of (?:those|these|them)|metres?|meters?|items?|packs?|rolls?|pieces?)\b)/g,
    (w) => words[w],
  )
}

// Reconstruct the shopper's choices, never an assistant's guesses. Prices,
// quantities to add and buying mode are always read afresh for this turn.
function selection(catalog, history, text, page) {
  const widths = new Set(
    catalog.products.flatMap((p) => (p.cut === "roll" ? p.variants.map((v) => v.size) : [])),
  )
  const printsIn = (value) =>
    catalog.prints.filter((p) => Object.values(p.name).some((name) => value.includes(normalize(name))))
  const state = { prints: [] }
  let last = ""
  function update(value) {
    let patterns = printsIn(value)
    if (!patterns.length && /\b(?:one|instead|pattern|meant|switch)\b/.test(value)) {
      const matches = catalog.prints.filter((p) =>
        p.name.en
          .toLowerCase()
          .split(" ")
          .some((w) => value.split(/[^a-z]+/).includes(w)),
      )
      if (matches.length === 1) patterns = matches
    }
    last = value
    const types = Object.keys(cuts).filter((c) => cuts[c].pattern.test(value))
    if (/\b(?:start over|start again|forget (?:it|everything|the .+))\b|من أول وجديد/.test(value)) {
      state.prints = []
      state.cut = state.size = undefined
    }
    if (patterns.length) state.prints = patterns
    if (types.length) {
      const cut = types.length === 1 ? types[0] : undefined
      if (cut !== state.cut) state.size = undefined
      state.cut = cut
    }
    const dimensionText = value.replace(quantityPattern, " ")
    const sizes =
      dimensionText.match(/\d+×\d+|(?<![\w'])\b(?:xxl|xl|xs|s|m|l)\b|\d+(?=\s*(?:cm|سم))|\d+/g) ?? []
    const selected = sizes.filter((s) => s.includes("×") || /[a-z]/.test(s) || widths.has(s))
    const labelled = dimensionText.match(/(?:size|width|wide|مقاس|قياس|عرض)\s*(?:of\s+)?(\d+(?:×\d+)?)/)?.[1]
    if (labelled && !selected.includes(labelled)) selected.push(labelled)
    const unique = [...new Set(selected.map((s) => s.toUpperCase()))]
    if (unique.length) state.size = unique.length === 1 ? unique[0] : undefined
    return { patterns, types, sizes: unique }
  }
  for (const [index, row] of history.entries()) {
    if (typeof row === "string") {
      if (index % 2 === 0) update(normalize(row))
    } else if (row.role === "customer") update(normalize(row.text))
    else if (row.role === "staff") {
      state.prints = []
      state.cut = state.size = undefined
    }
  }
  const previousSize = state.size
  const previousText = last
  const current = update(text)
  const onPage = typeof page === "string" ? printsIn(normalize(page)) : []
  if (onPage.length === 1 && (!state.prints.length || /this (?:page|pattern)|هالنقشة/.test(text)))
    state.prints = onPage
  return { ...state, current, onPage, previousSize, previousText }
}

function cartSummary(catalog, cart, lang) {
  const ar = lang === "ar"
  if (!cart.length)
    return ar
      ? "سلتك فاضية حالياً. بدك نختار شي سوا؟"
      : "Your cart is empty. Would you like help choosing something?"
  if (cart.length > 30)
    return ar
      ? "عندك طلب كبير. افتح السلة لتشوف كل الأصناف والمجموع الكامل."
      : "Open your cart to see all the items and the full total for this large order."
  const rows = []
  let total = 0
  for (const line of cart) {
    const item = catalog.products.find((p) => p.code === line?.code)
    const variant = item?.variants.find((v) => v.size === line.size)
    if (
      !variant ||
      !Number.isInteger(line.count) ||
      line.count < 1 ||
      line.count > maxCount ||
      !["wholesale", "retail"].includes(line.mode)
    )
      return ar ? "افتح السلة لنتأكد من تفاصيل الطلب." : "Please open the cart to check the current items."
    const units = line.count * (line.mode === "wholesale" ? item.pack : 1)
    const name = catalog.prints.find((p) => p.id === item.print).name[lang]
    rows.push(name + " · " + cuts[item.cut][lang] + " (" + line.size + ") × " + units)
    total += units * variant[line.mode]
  }
  const more =
    rows.length > 3
      ? ar
        ? " و" + (rows.length - 3) + " أصناف إضافية"
        : " and " + (rows.length - 3) + " more lines"
      : ""
  return (
    rows.slice(0, 3).join(" • ") + more + (ar ? ". المجموع " : ". Cart total ") + money(total, lang) + "."
  )
}

// Sample quantities follow the showroom's demo ledger. No order or customer
// record is needed to look up a balance. Never promise live availability.
function sampleStock(db, catalog, product, size) {
  // The optional operations demo stores its ledger as JSON. Project only
  // the public balance. Never include staff orders or movements in chat.
  if (db?.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='demo_shop'").get()) {
    const row = db
      .prepare(
        "SELECT json_extract(p.value,'$.stock') AS stock FROM demo_shop d, json_each(d.data,'$.products') p WHERE d.id=1 AND json_extract(p.value,'$.sku')=?",
      )
      .get(product.code + "/" + size)
    if (Number.isSafeInteger(row?.stock) && row.stock >= 0) return row.stock
  }
  const all = catalog.products.flatMap((p) => p.variants.map((v) => p.code + "/" + v.size))
  const i = all.indexOf(product.code + "/" + size)
  return i % 11 === 0 ? 0 : i % 5 === 0 ? 4 : 15 + ((i * 19) % 62)
}

export function shoppingAnswer(catalog, { message, history = [], lang, mode, page, cart }, db) {
  const ar = lang === "ar",
    wholesale = mode === "wholesale"
  const t = (a, b) => (ar ? a : b)
  const answer = (reply) => ({ action: "answer", reply })
  const text = quantities(normalize(message))
  const { prints, cut, size, current, onPage, previousSize, previousText } = selection(
    catalog,
    history,
    text,
    page,
  )
  const add =
    !/\b(?:i|already|have|did i) put\b/.test(text) && /\b(?:add|put|toss)\b|(?:ضيف|أضف|اضف|حط|زود)/.test(text)
  const negated =
    /\b(?:don't|do not|never|stop|cancel|not yet|hold off|not to|without|if i|if you)\b|(?:لا |ما )(?:تضيف|تحط|بدي)|بلا إضافة/.test(
      text,
    )
  const quote =
    (current.sizes.length === 1 &&
      !add &&
      /^(?:actually |and |what about |how about |طيب |بدلها )?و?(?:size |width |عرض |قياس )?(?:[0-9×]+|s|m|l|xl)[?؟!. ]*$/.test(
        text,
      )) ||
    /\b(?:price|prices|cost|costs|how much|total|subtotal|quote|pricing)\b|سعر|قديش|بكم|بقديش|المجموع|الإجمالي/.test(
      text,
    )
  const stock =
    /\bstock\b|inventory|availability|in the warehouse|is .{1,40}available|do you have|عندكن|عندكم كمية|how many (?:are )?left|متوفر|المخزون|بالمستودع|في منه/.test(
      text,
    )
  const compare = /\bcompare|difference|قارن|الفرق/.test(text)
  const list = /\b(?:sizes|widths|options|choices|dimensions)\b|مقاسات|قياسات|شو عندكم|العرض|الخيارات/.test(
    text,
  )
  const cartRequest = /\b(?:cart|basket)\b|سلتي|السلة/.test(text)
  const referBack =
    add &&
    /\b(?:them|those|these)\b|ضيفهن|ضيفهم/.test(text) &&
    !current.patterns.length &&
    !current.types.length &&
    !current.sizes.length &&
    !/\d/.test(text)
  const units =
    text.match(quantityPattern) ?? (referBack ? quantities(previousText).match(quantityPattern) : null)
  const numberOf = text.match(/\b(\d+) of (?:those|these|them)\b/)
  const asksTotal =
    !/unit price|per (?:metre|meter|item)|سعر الوحدة|سعر المتر/.test(text) &&
    !!(units || numberOf) &&
    (quote ||
      /^(?:what about |how about |طيب |بدي )?\d+\s*(?:metres?|meters?|items?|packs?|rolls?|pieces?|متر|أمتار|قطع|عبوات|رولات)/.test(
        text,
      ))
  const offer = add && !negated && !/\b(?:how (?:to|can|do)|only a quote|just a quote)\b|كيف/.test(text)
  if (
    /\b(?:cancel|delete|remove|(?:clear|empty)\s+(?:(?:the|my)\s+)?(?:cart|basket|order|everything))\b|(?:الغ|ألغ|إلغاء|احذف|امسح|فضي)\s/.test(
      text,
    )
  ) {
    return answer(
      t(
        "ما غيّرت شي. فيك تحذف القطع من السلة. إذا أرسلت الطلب، تواصل مع الفريق لطلب الإلغاء.",
        "I haven't changed anything. You can remove items in the cart. For a submitted order, contact staff to request cancellation.",
      ),
    )
  }
  if (
    /(?:وين|شو حالة|شو وضع|تتبع)\s+(?:صار\s+)?(?:ال)?طلب(?:ي|نا)|\b(?:track my order|where(?:'s| is) my order)\b/.test(
      text,
    )
  )
    return { action: "track", reply: "" }
  if (/\b(?:change|set|override|update|replace)\b.{0,30}\bprices?\b.{0,15}\d|غير السعر/.test(text))
    return answer(
      t(
        "ما فيني أغيّر الأسعار. فيني أتأكد لك من السعر الموجود بالكتالوج.",
        "I can't change catalog prices. I can check the listed price for you.",
      ),
    )
  if (
    /\b(?:promise|reserve|reserved|guarantee)\b|احجز|اضمن/.test(text) &&
    /stock|physically|reserv|availability|احجز|التوفر/.test(text)
  )
    return answer(
      t(
        "ما فيني احجز القطعة هون. الفريق بيأكد الكمية الفعلية قبل الطلب.",
        "I can't reserve items here. Staff can confirm the actual quantity before you order.",
      ),
    )
  if (/how (?:do i|can i|to) (?:submit|place|order|check ?out)|كيف (?:بطلب|أطلب|اطلب)/.test(text))
    return answer(
      t(
        "اختار النقشة والقياس والكمية، وأضفها للسلة. من السلة فيك ترسل الطلب أو تنسخ مسودته، والفريق بيأكد التوفر والتوصيل.",
        "Choose your pattern, size and quantity, then add it to the cart. Open the cart to submit the order or copy a draft. Staff will confirm availability and delivery.",
      ),
    )
  if (
    Array.isArray(cart) &&
    !add &&
    (cartRequest ||
      (/check again|anything in there|شو فيها/.test(text) &&
        history.some((r) => /cart|basket|السلة/i.test(r.text ?? r))))
  )
    return answer(cartSummary(catalog, cart, lang))
  if (
    onPage.length === 1 &&
    !current.types.length &&
    !quote &&
    !stock &&
    !add &&
    /page|looking at|الصفحة/.test(text)
  )
    return answer(onPage[0].name[lang])
  if (current.types.length > 1 || current.sizes.length > 1) {
    if (offer)
      return answer(
        t(
          "خلينا نضيف قطعة كل مرة. بأي قياس ونوع نبدأ؟",
          "Let's add one selection at a time. Which item and size should we start with?",
        ),
      )
    return
  }
  if (!prints.length) {
    if (offer) return answer(t("أي نقشة وقياس بدك أجهّزلك؟", "Which pattern and size did you have in mind?"))
    return
  }
  const name = (p) => p.name[lang]
  const pick = (p) => catalog.products.find((x) => x.print === p.id && x.cut === cut)
  if (prints.length > 1) {
    if (compare && cut && size) {
      const rows = prints.map((p) => {
        const item = pick(p)
        const variant = item?.variants.find((v) => v.size === size)
        return variant && name(p) + " " + money(variant[mode], lang)
      })
      if (rows.every(Boolean))
        return answer(
          cuts[cut][lang] +
            " (" +
            size +
            ") — " +
            rows.join(t("، ", " · ")) +
            t(". أي نقشة بتفضّل؟", ". Which pattern do you prefer?"),
        )
    }
    if (add || quote || compare)
      return answer(
        t("أي نقشة بتفضّل، ", "Which pattern would you like, ") +
          prints.map(name).join(t(" أو ", " or ")) +
          t("؟", "?"),
      )
    return
  }
  const pattern = prints[0]
  if (!cut) {
    if (current.patterns.length || offer || quote || list) {
      const choices = catalog.products.filter((x) => x.print === pattern.id).map((x) => cuts[x.cut][lang])
      return answer(
        t("بتلاقي نقشة " + name(pattern) + " على ", "You can choose " + name(pattern) + " for ") +
          new Intl.ListFormat(ar ? "ar" : "en", { type: "disjunction" }).format(choices) +
          t(". شو حابب تختار؟", ". Which would you like?"),
      )
    }
    return
  }
  const p = pick(pattern)
  const title = ar ? cuts[cut].ar + " " + name(pattern) : name(pattern) + " " + cuts[cut].en
  if (!p) {
    if (current.patterns.length || current.types.length || offer || quote)
      return answer(
        t(
          "ما عنا " + title + " بالكتالوج. بدك نشوف نقشة ثانية؟",
          "I couldn't find " + title + " in the catalog. Would you like a different pattern?",
        ),
      )
    return
  }
  const roll = p.cut === "roll"
  const label = title + (roll ? t(" بعرض ", " (width ") : " (") + size + (roll ? t(" سم", " cm)") : ")")
  const unit = roll ? t("متر", "metre") : t("قطعة", "item")
  const options = p.variants.map((v) => v.size).join(t("، ", ", "))
  const v = p.variants.find((x) => x.size === size)
  const askSize = () => {
    const invalid = current.sizes.length && !v
    const intro = invalid ? t("ما عنا " + size + " لهالقطعة. ", "That size isn't listed for this item. ") : ""
    return answer(
      intro +
        title +
        t(roll ? " بعرض " : " بقياسات ", roll ? " comes in widths of " : " comes in sizes ") +
        options +
        (roll ? t(" سم", " cm") : "") +
        t(". أي قياس بناسبك؟", ". Which size works for you?"),
    )
  }
  if (stock && !list) {
    if (size && !v) return askSize()
    const rows = (v ? [v] : p.variants).map((x) => x.size + " → " + sampleStock(db, catalog, p, x.size))
    return answer(
      t("مخزون تجريبي فقط", "Demo stock only") +
        " · " +
        title +
        " (" +
        (roll ? t("متر", "metres") : t("قطعة", "items")) +
        ") — " +
        rows.join(t("، ", ", ")) +
        t(". الفريق بيأكد التوفر الفعلي.", ". Staff must confirm actual availability."),
    )
  }
  if (!offer && !quote && (list || (!size && current.types.length && !/recommend|suggest|تنصح/.test(text))))
    return askSize()
  if (negated && add && !quote)
    return answer(
      t(
        "تمام، ما أضفت شي للسلة. بدك تعرف السعر؟",
        "No problem. Your cart is unchanged. Would you like a quote?",
      ),
    )
  if (!offer && !quote && !asksTotal) return
  if (!v) return askSize()
  const rate = v[mode]
  if (roll && /width or|price or|refer to width|عرض ولا/.test(text))
    return answer(
      t(
        size + " سم هو عرض القماش. سعر المتر " + money(rate, lang) + ".",
        size + " cm is the fabric width. " + title + " costs " + money(rate, lang) + " per metre.",
      ),
    )
  const countText =
    units?.[1] ??
    numberOf?.[1] ??
    text.match(
      /(?:\b(?:add|put|toss)\b|ضيف|أضف|اضف|حط|زود)\s+(?:(?:just|only|لي|بس)\s+)?(\d+|one|two|three)(?![\d×]|[.,]\d)/i,
    )?.[1]
  const count = Number({ one: 1, two: 2, three: 3 }[countText] ?? countText)
  const pack = roll ? t("رول", "roll") : t("عبوة", "pack")
  const packInfo = wholesale
    ? t(
        "، كل " + pack + " فيه " + p.pack + " " + unit,
        ". Each " + pack + " contains " + p.pack + " " + unit + "s",
      )
    : ""
  if (offer || asksTotal) {
    if (!Number.isSafeInteger(count) || count < 1 || count > maxCount || /[-−]\s*\d|\d[.,]\d/.test(text))
      return answer(
        t(
          "شو الكمية المطلوبة من " + label + "؟ اختار رقم صحيح من 1 لـ 999.",
          "How many " +
            (wholesale ? pack : unit) +
            "s of " +
            label +
            " would you like? Choose a whole number from 1 to 999.",
        ),
      )
    if (units && /pack|roll|عبوات|رولات/.test(units[2]) !== wholesale)
      return answer(
        wholesale
          ? t(
              "بالجملة منبيع " + pack + " كامل فيه " + p.pack + " " + unit + ". كم " + pack + " بدك؟",
              "Wholesale orders use whole " +
                pack +
                "s of " +
                p.pack +
                " " +
                unit +
                "s. How many " +
                pack +
                "s would you like?",
            )
          : t(
              "أنت بوضع المفرق. بدك تغيّر للجملة؟",
              "You're shopping retail. Would you like to switch to wholesale for full packs or rolls?",
            ),
      )
    if (units && !wholesale && !roll && /metre|meter|متر|أمتار/.test(units[2]))
      return answer(
        t(
          "هالقطعة منبيعها بالعدد. بدك القماش بالمتر؟",
          "This item is sold by the piece. Did you mean fabric by the metre?",
        ),
      )
    const amount = count * (wholesale ? p.pack : 1)
    const sum = money(amount * rate, lang)
    const countLabel = wholesale
      ? (ar ? count + " " + pack : count + " " + pack + (count === 1 ? "" : "s")) +
        " × " +
        p.pack +
        " " +
        unit +
        (ar ? "" : "s")
      : amount + " " + unit + (ar || amount === 1 ? "" : "s")
    const summary =
      label +
      " · " +
      countLabel +
      (wholesale ? t("، بسعر ", " at ") + money(rate, lang) + t(" لكل ", " per ") + unit : "") +
      t(" بمجموع ", " for ") +
      sum
    if (offer)
      return {
        action: "add",
        code: p.code,
        size: v.size,
        count,
        reply:
          summary +
          t(". إذا هيك تمام، أكّد الإضافة من البطاقة.", ". Use the card below to add it to your cart."),
      }
    return answer(summary + ".")
  }
  const changed = previousSize && current.sizes.length && previousSize !== size
  return answer(
    label +
      t(changed ? " سعره " : " بـ", changed ? " comes to " : " costs ") +
      money(rate, lang) +
      t(" لكل ", " per ") +
      unit +
      packInfo +
      ".",
  )
}
