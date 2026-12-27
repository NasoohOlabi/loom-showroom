/** Retail and wholesale are per metre or finished item, in whole sample SYP.
 * A buyer chooses whole rolls/packs for wholesale. A print can have any subset of the cuts. */
export type Locale = "ar" | "en"
export type Copy = Record<Locale, string>
export const say = (ar: string, en: string): Copy => ({ ar, en })
export type Mode = "wholesale" | "retail"
export const modes: readonly Mode[] = ["wholesale", "retail"]
export const isMode = (v: unknown): v is Mode => v === "retail" || v === "wholesale"
export const modeName = {
  wholesale: say("جملة", "Wholesale"),
  retail: say("مفرّق", "Retail"),
}

export const cuts = {
  roll: {
    code: "F",
    title: say("قماش قطني", "Cotton fabric"),
    nav: say("الأقمشة", "Fabric"),
    option: say("عرض القماش", "Fabric width"),
    single: say("متر", "metre"),
    bulk: say("لفّة", "roll"),
    detail: say(
      "قطن مطبوع بنسيج سادة. نبيع المفرّق بالمتر الكامل، والجملة باللفّة الكاملة من عرض واحد.",
      "Plain-weave printed cotton. Choose whole metres for a cut or a full roll in one width for wholesale.",
    ),
    keywords: "قماش أقمشة قطن رول طاقة توب متر لفات fabric cloth cotton bolts rolls meters",
  },
  bed: {
    code: "B",
    title: say("طقم شراشف", "Sheet set"),
    nav: say("الشراشف", "Bedding"),
    option: say("قياس الفرشة", "Mattress size"),
    single: say("طقم", "set"),
    bulk: say("ربطة", "pack"),
    detail: say(
      "شرشف قطني مطّاط مع غطاءين للوسائد بقياس 50 × 70 سم. القياس يطابق عرض الفرشة وطولها. كل ربطة من قياس واحد.",
      "One fitted cotton sheet and two 50 × 70 cm pillowcases. Choose the mattress width and length. Each pack contains one size.",
    ),
    keywords: "شراشف شرشف ملايات ملاية سرير فرشة تخت مفروشات bed sheets bedding linen fitted",
  },
  table: {
    code: "T",
    title: say("مفرش طاولة", "Tablecloth"),
    nav: say("مفارش الطاولة", "Table linen"),
    option: say("قياس المفرش", "Cloth size"),
    single: say("مفرش", "cloth"),
    bulk: say("ربطة", "pack"),
    detail: say(
      "مفرش قطني مستطيل بحواف مخيّطة. القياس للمفرش بكامله، ويشمل الجزء المتدلّي عن طرف الطاولة.",
      "Rectangular cotton tablecloth with a finished hem. The dimensions include the overhang on all four sides.",
    ),
    keywords: "مفرش مفارش سفرة مائدة طاولة غطاء table cloth tablecloth linen",
  },
  set: {
    code: "P",
    title: say("بيجاما قطنية", "Pyjama set"),
    nav: say("ملابس البيت", "Homewear"),
    option: say("المقاس", "Size"),
    single: say("طقم", "set"),
    bulk: say("ربطة", "pack"),
    detail: say(
      "قميص بأكمام طويلة مع بنطال واسع من القطن المطبوع. اختاري المقاس لكل ربطة على حدة.",
      "A long-sleeve shirt and loose trousers in matching printed cotton. Choose one size for each pack.",
    ),
    keywords: "بيجاما بجامة بيجامات قميص ملابس نوم طقم pajamas pyjamas homewear loungewear",
  },
}
export type Cut = keyof typeof cuts
export const cutOrder: Cut[] = ["roll", "bed", "table", "set"]
export type Price = Record<Mode, number>
export type Variant = Price & { size: string }
export type Product = {
  code: string
  print: string
  cut: Cut
  pack: number
  variants: [Variant, ...Variant[]]
}
export type Design = {
  id: string
  number: string
  name: Copy
  description: Copy
  /** Cropping position for the square swatch, measured at the unscaled master. */
  swatch: [number, number, number]
  items: [Product, ...Product[]]
}
type CutData = {
  cut: Cut
  pack: number
  variants: [Variant, ...Variant[]]
}
type PrintSpec = Omit<Design, "items"> & { fabric: CutData; finishes: CutData[] }
function design({ fabric, finishes, ...pattern }: PrintSpec): Design {
  function item(cut: CutData): Product {
    return { ...cut, print: pattern.id, code: cuts[cut.cut].code + "-" + pattern.number }
  }
  return { ...pattern, items: [item(fabric), ...finishes.map(item)] }
}
function price(size: string, retail: number, wholesale: number): Variant {
  return { size, retail, wholesale }
}
function roll(metres: number, standard: [number, number], wide: [number, number]): CutData {
  return { cut: "roll", pack: metres, variants: [price("150", ...standard), price("240", ...wide)] }
}
function bed(retail: number, wholesale: number): CutData {
  return {
    cut: "bed",
    pack: 4,
    variants: [
      price("120×200", retail, wholesale),
      price("160×200", retail + 220, wholesale + 180),
      price("180×200", retail + 350, wholesale + 275),
    ],
  }
}
function table(retail: number, wholesale: number): CutData {
  return {
    cut: "table",
    pack: 6,
    variants: [price("140×180", retail, wholesale), price("140×240", retail + 180, wholesale + 140)],
  }
}
function pyjamas(retail: number, wholesale: number): CutData {
  return {
    cut: "set",
    pack: 6,
    variants: [
      price("S", retail, wholesale),
      price("M", retail, wholesale),
      price("L", retail, wholesale),
      price("XL", retail, wholesale),
    ],
  }
}

export const collection: [Design, ...Design[]] = [
  design({
    id: "jasmine",
    number: "01",
    name: say("ياسمين أزرق", "Blue jasmine"),
    description: say(
      "زهرة ياسمين بخمس بتلات، تتسلّق أغصانها الزرقاء أرضية عاجية.",
      "Five-petal jasmine flowers wind along deep blue stems on ivory cotton.",
    ),
    swatch: [270, 162, 390],
    fabric: roll(30, [320, 245], [465, 360]),
    finishes: [bed(2190, 1700), pyjamas(1980, 1540)],
  }),
  design({
    id: "pomegranate",
    number: "02",
    name: say("رمّان وردي", "Pink pomegranate"),
    description: say(
      "حبّات رمّان مفتوحة وزهر صغير بين أوراق خضراء على وردي هادئ.",
      "Split pomegranates and little blossoms nestle among green leaves on blush pink.",
    ),
    swatch: [265, 150, 490],
    fabric: roll(25, [340, 265], [495, 385]),
    finishes: [table(1350, 1020), bed(2290, 1770)],
  }),
  design({
    id: "olive",
    number: "03",
    name: say("خطّ الزيتون", "Olive stripe"),
    description: say(
      "خطوط زيتية رفيعة يتناوب فيها لون ورق الزيتون مع لون القطن الطبيعي.",
      "Fine olive stripes alternate with the natural shade of unbleached cotton.",
    ),
    swatch: [135, 120, 470],
    fabric: roll(40, [295, 220], [425, 330]),
    finishes: [bed(1980, 1550), table(1250, 920)],
  }),
  design({
    id: "honey",
    number: "04",
    name: say("مربّعات العسل", "Honey check"),
    description: say(
      "مربّعات صغيرة بلون العسل تتدرّج بين الأصفر الدافئ والأبيض.",
      "Honey-yellow squares cross soft ivory threads to form a gingham check.",
    ),
    swatch: [165, 165, 460],
    fabric: roll(30, [280, 215], [420, 325]),
    finishes: [table(1190, 890)],
  }),
  design({
    id: "dusk",
    number: "05",
    name: say("نجوم الليل", "Evening stars"),
    description: say(
      "نجوم ثمانية بألوان الليلك والعاج تتوزّع على قماش بنفسجي غامق.",
      "Small eight-point stars in lilac and ivory scatter over a deep plum ground.",
    ),
    swatch: [425, 125, 455],
    fabric: roll(25, [335, 250], [480, 370]),
    finishes: [bed(2270, 1750)],
  }),
  design({
    id: "cherry",
    number: "06",
    name: say("خطّ الكرز", "Cherry stripe"),
    description: say(
      "خطوط عريضة بلون الكرز، يفصل بينها شريط وردي بالعرض نفسه.",
      "Broad cherry-red and pale pink stripes run side by side in equal widths.",
    ),
    swatch: [375, 95, 475],
    fabric: roll(30, [310, 235], [450, 345]),
    finishes: [bed(2140, 1650), pyjamas(1920, 1490)],
  }),
]
export const allProducts = (designs: Design[]) => designs.flatMap((d) => d.items)
export const photoId = (p: Product) => p.print + "-" + p.cut
export const itemName = (p: Product, d: Design, lang: Locale) =>
  lang === "ar"
    ? cuts[p.cut].title.ar + " " + d.name.ar
    : d.name.en + " " + cuts[p.cut].title.en.toLowerCase()
export function sizeText(cut: Cut, size: string, lang: Locale) {
  if (cut === "set") return size
  // Keep the width before the length in native selects and copied Arabic text.
  const mark = lang === "ar" && size.includes("×") ? "\u200e" : ""
  return mark + size.replace("×", " × ") + (lang === "ar" ? " سم" : " cm")
}
export const money = (amount: number, lang: Locale) =>
  amount.toLocaleString("en-US") + (lang === "ar" ? " ل.س" : " SYP")
export function packText(p: Product, lang: Locale) {
  const count = p.pack
  if (lang === "ar") {
    if (p.cut === "roll") return "لفّة " + count + " م"
    return "ربطة " + count + (p.cut === "table" ? " مفارش" : " أطقم")
  }
  return p.cut === "roll" ? count + " m roll" : "Pack of " + count
}

export function checkCollection(designs: Design[]) {
  const unique = new Set<string>()
  function check(key: string) {
    if (unique.has(key)) throw Error("Duplicate catalog key " + key)
    unique.add(key)
  }
  if (!designs.length) throw Error("Empty catalog")
  for (const d of designs) {
    if (
      !/^[a-z][a-z0-9-]*$/.test(d.id) ||
      !/^\d{2,4}$/.test(d.number) ||
      d.items[0].cut !== "roll" ||
      !d.name.ar.trim() ||
      !d.name.en.trim()
    )
      throw Error("Invalid print " + d.id)
    check(d.id)
    for (const p of d.items) {
      check(p.code)
      if (
        p.print !== d.id ||
        p.code !== cuts[p.cut].code + "-" + d.number ||
        !Number.isInteger(p.pack) ||
        p.pack < 2 ||
        p.pack > 500
      )
        throw Error("Invalid pack or code " + p.code)
      for (const v of p.variants) {
        check(p.code + "/" + v.size)
        if (!v.size || !validPrices(v)) throw Error("Invalid size or price " + p.code)
      }
    }
  }
}
export function validPrices(p: Price) {
  return (
    Number.isInteger(p.retail) &&
    Number.isInteger(p.wholesale) &&
    p.wholesale > 0 &&
    p.wholesale <= p.retail &&
    p.retail <= 10000000
  )
}
