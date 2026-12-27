import { useState } from "preact/hooks"
import type { TargetedSubmitEvent } from "preact"
import {
  collection,
  cuts,
  itemName,
  modeName,
  money,
  say,
  sizeText,
  validPrices,
  type Mode,
} from "../catalog"
import { brandText, inks, isInk, newId, readEdition, type Edition, type NewFabric } from "../edition"
import { pathFor, productPath } from "../routes"
import { lookup } from "../media"
import { Icon } from "../view/icons"
import { compressPhoto, type ViewModel } from "./data"
import { Batch } from "./batch"

export type Panel = "brand" | "prices" | "add"
type Props = { vm: ViewModel; setPath: (s: string) => void }

function Identity({ vm, setPath }: Props) {
  const { t, lang, kit } = vm
  const { edition: ed } = kit
  const [names, setNames] = useState(ed.brand)
  const update = (patch: Partial<Edition>) => vm.update({ ...kit, edition: { ...ed, ...patch } })
  const changeName = (language: "ar" | "en", value: string) => {
    const next = { ...names, [language]: value }
    setNames(next)
    const ar = brandText(next.ar),
      en = brandText(next.en)
    if (ar && en) update({ brand: say(ar, en) })
  }
  function changeDefault(mode: Mode) {
    update({ mode })
    setPath(pathFor(lang, "fabric"))
  }
  return (
    <div class="editor-fields">
      <div class="identity-fields">
        <label>
          {t("الاسم العربي", "Arabic name")}
          <input
            dir="rtl"
            name="arabic"
            maxlength={28}
            required
            value={names.ar}
            onInput={(e) => changeName("ar", e.currentTarget.value)}
          />
        </label>
        <label>
          {t("الاسم الإنكليزي", "English name")}
          <input
            dir="ltr"
            name="english"
            maxlength={28}
            required
            value={names.en}
            onInput={(e) => changeName("en", e.currentTarget.value)}
          />
        </label>
      </div>
      {(!brandText(names.ar) || !brandText(names.en)) && (
        <p role="alert">{t("أدخل اسماً في كل لغة.", "Enter both names.")}</p>
      )}
      <fieldset>
        <legend>{t("لون المتجر", "Shop colour")}</legend>
        <div class="ink-palette">
          {Object.keys(inks).map(
            (k) =>
              isInk(k) && (
                <button
                  type="button"
                  class="ink"
                  style={{ "--dye": inks[k].color }}
                  title={inks[k].label[lang]}
                  aria-label={inks[k].label[lang]}
                  aria-pressed={k === ed.ink}
                  onClick={() => update({ ink: k })}
                >
                  {k === ed.ink && <Icon name="check" size={20} />}
                </button>
              ),
          )}
        </div>
      </fieldset>
      <label>
        {t("النقشة الأولى في التشكيلة", "Featured print")}
        <select
          value={ed.featured}
          name="featured"
          onChange={(e) => {
            update({ featured: e.currentTarget.value })
            setPath(pathFor(lang, "prints"))
          }}
        >
          {vm.store.prints.map((d) => (
            <option value={d.id}>{d.name[lang]}</option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>{t("الأسعار عند أول زيارة", "Prices on first visit")}</legend>
        <div class="segmented">
          <button aria-pressed={ed.mode === "wholesale"} onClick={() => changeDefault("wholesale")}>
            {modeName.wholesale[lang]}
          </button>
          <button aria-pressed={ed.mode === "retail"} onClick={() => changeDefault("retail")}>
            {modeName.retail[lang]}
          </button>
        </div>
      </fieldset>
      <label class="check-line">
        <input
          type="checkbox"
          name="homewear"
          checked={ed.homewear}
          onChange={(e) => {
            update({ homewear: e.currentTarget.checked })
            setPath(pathFor(lang, "catalog"))
          }}
        />
        {t("عرض قسم ملابس البيت", "Show the homewear section")}
      </label>
      <span class="studio-note">
        {t(
          "تظهر التغييرات مباشرة هنا، وتبقى نسخة المتجر المنشورة كما هي.",
          "Your preview changes immediately. Visitors keep seeing the published shop.",
        )}
      </span>
    </div>
  )
}

function Prices({ vm, setPath }: Props) {
  const [bulk, setBulk] = useState(false)
  return (
    <>
      <button
        type="button"
        class="studio-link swap-pricing"
        onClick={() => {
          setBulk(!bulk)
          setPath(pathFor(vm.lang, bulk ? productPath(vm.store.lead.items[0]) : "order"))
        }}
      >
        <Icon name={bulk ? "edit" : "list"} size={17} />
        {bulk
          ? vm.t("تعديل قياس واحد", "Edit one size")
          : vm.t("تعديل أسعار قسم كامل", "Adjust a whole category")}
      </button>
      {bulk ? <Batch vm={vm} setPath={setPath} /> : <OnePrice vm={vm} setPath={setPath} />}
    </>
  )
}

function OnePrice({ vm, setPath }: Props) {
  const { kit, store, lang, t } = vm
  const [code, setCode] = useState(store.lead.items[0].code)
  const product = store.products.find((p) => p.code === code) ?? store.lead.items[0]
  const [size, setSize] = useState(product.variants[0].size)
  const v = product.variants.find((v) => v.size === size) ?? product.variants[0]
  const [rates, setRates] = useState({ retail: String(v.retail), wholesale: String(v.wholesale) })
  const raw = { retail: Number(rates.retail), wholesale: Number(rates.wholesale) }
  const ok = validPrices(raw)
  const cut = cuts[product.cut]
  const select = (code: string, size?: string) => {
    const p = store.products.find((p) => p.code === code)
    if (!p) return
    const next = p.variants.find((v) => v.size === size) ?? p.variants[0]
    setCode(code)
    setSize(next.size)
    setRates({ retail: String(next.retail), wholesale: String(next.wholesale) })
    setPath(pathFor(lang, productPath(p)) + "?size=" + encodeURIComponent(next.size))
  }
  const apply = (event: TargetedSubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!ok) return
    const other = kit.edition.rates.filter((r) => r.code !== product.code || r.size !== v.size)
    const edition = { ...kit.edition, rates: [...other, { code: product.code, size: v.size, ...raw }] }
    vm.update({ ...kit, edition })
    setPath(pathFor(lang, productPath(product)) + "?size=" + encodeURIComponent(v.size))
    vm.notice(t("تحدّث السعر في الكتالوج والطلب والحملة.", "Updated the catalog, quote and campaign."))
  }
  return (
    <form class="editor-fields" onSubmit={apply}>
      <label>
        {t("المنتج", "Product")}
        <select name="price-product" value={product.code} onChange={(e) => select(e.currentTarget.value)}>
          {store.prints.flatMap((d) =>
            d.items.map((p) => (
              <option value={p.code}>
                {p.code} · {itemName(p, d, lang)}
              </option>
            )),
          )}
        </select>
      </label>
      <label>
        {cut.option[lang]}
        <select
          name="price-size"
          value={v.size}
          onChange={(e) => select(product.code, e.currentTarget.value)}
        >
          {product.variants.map((s) => (
            <option value={s.size}>{sizeText(product.cut, s.size, lang)}</option>
          ))}
        </select>
      </label>
      <div class="pair">
        <label>
          {t("مفرّق", "Retail")} / {cut.single[lang]}
          <input
            type="number"
            inputMode="numeric"
            name="retail"
            min="1"
            max="10000000"
            required
            value={rates.retail}
            onInput={(e) => setRates({ ...rates, retail: e.currentTarget.value })}
          />
        </label>
        <label>
          {t("جملة", "Wholesale")} / {cut.single[lang]}
          <input
            type="number"
            inputMode="numeric"
            name="wholesale"
            min="1"
            max="10000000"
            required
            value={rates.wholesale}
            onInput={(e) => setRates({ ...rates, wholesale: e.currentTarget.value })}
          />
        </label>
      </div>
      {ok ? (
        <div class="change-summary">
          <small>
            {t("سعر ", "Price per ")}
            {cut.bulk[lang]} · {product.pack} {product.cut === "roll" ? t("م", "m") : t("قطع", "items")}
          </small>
          <strong>
            <bdi>{money(v.wholesale * product.pack, lang)}</bdi> <Icon name="arrow" size={18} />{" "}
            <bdi>{money(raw.wholesale * product.pack, lang)}</bdi>
          </strong>
        </div>
      ) : (
        <p role="alert">
          {t(
            "أدخل أسعاراً صحيحة وموجبة. سعر الجملة لا يتجاوز المفرّق.",
            "Use positive whole prices. Wholesale cannot exceed retail.",
          )}
        </p>
      )}
      <button class="studio-primary" type="submit" disabled={!ok}>
        {t("طبّق السعر على المعاينة", "Apply price to preview")}
      </button>
      <span class="studio-note">
        {t(
          "راجع سعر الوحدة والمجموع في الطلب. كل قياس له سعر مستقل.",
          "Check the unit price and order total. Each size has its own rate.",
        )}
      </span>
    </form>
  )
}

function AddFabric({ vm, setPath }: Props) {
  const { kit, lang, t } = vm
  const codes = [
    ...collection.map((d) => Number(d.number)),
    ...kit.edition.extras.map((f) => Number(f.number)),
  ]
  const nextNumber = String(Math.max(...codes) + 1).padStart(2, "0")
  const [photo, setPhoto] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const hasLemon = kit.edition.extras.some((f) => f.art === "lemon")
  const [names, setNames] = useState(hasLemon ? say("", "") : say("ليمون الشام", "Damascus lemon"))
  const upload = async (file?: File) => {
    if (!file) return
    setError("")
    setBusy(true)
    try {
      const image = await compressPhoto(file)
      setPhoto(image)
      if (names.en === "Damascus lemon") setNames(say("", ""))
    } catch {
      setError(
        t(
          "تعذّرت قراءة الصورة. اختر صورة أصغر من 16 ميغابايت بصيغة JPG أو PNG أو WebP.",
          "Choose a JPG, PNG or WebP under 16 MB.",
        ),
      )
    } finally {
      setBusy(false)
    }
  }
  const add = (e: TargetedSubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (busy) return
    const data = new FormData(e.currentTarget)
    const fabric: NewFabric = {
      name: names,
      number: nextNumber,
      width: Number(data.get("width")),
      metres: Number(data.get("metres")),
      retail: Number(data.get("retail")),
      wholesale: Number(data.get("wholesale")),
      art: photo ? "upload" : "lemon",
    }
    const id = newId(fabric)
    try {
      const edition = readEdition({ ...kit.edition, featured: id, extras: [...kit.edition.extras, fabric] })
      const uploads = { ...kit.uploads }
      if (photo) uploads[id] = photo
      vm.update({ edition, uploads })
      setPath(pathFor(lang, "products/f-" + fabric.number))
      vm.notice(t("أُضيفت النقشة وأصبحت جاهزة للعرض والحملة.", "Added the print to the shop and campaign."))
      setPhoto("")
      setNames(say("", ""))
      setError("")
    } catch {
      setError(
        t(
          "راجع الاسمين والأسعار. سعر الجملة لا يتجاوز المفرّق.",
          "Check both names and prices. Wholesale cannot exceed retail.",
        ),
      )
    }
  }
  if (kit.edition.extras.length >= 12)
    return (
      <p>
        {t(
          "حُفظت 12 إضافة في نسخة العرض. صدّرها للفريق.",
          "This demo contains 12 additions. Export the file for your team.",
        )}
      </p>
    )
  return (
    <form class="editor-fields" onSubmit={add}>
      <div class="upload-row">
        {(photo || !hasLemon) && (
          <img src={photo || lookup(vm.images.photos, "lemon-roll").src} alt="" width={83} height={96} />
        )}
        <div>
          <strong>
            {t("القماش الجديد", "New fabric")} <bdi>F-{nextNumber}</bdi>
          </strong>
          <label class="file-label">
            {t("اختر صورة من جهازك", "Choose a local photo")}
            <input
              type="file"
              name="upload"
              accept="image/png,image/jpeg,image/webp,image/avif"
              disabled={busy}
              onChange={(e) => {
                void upload(e.currentTarget.files?.[0])
                e.currentTarget.value = ""
              }}
            />
          </label>
          <small>{t("تبقى الصورة على هذا الجهاز.", "The picture stays on this device.")}</small>
        </div>
      </div>
      <div class="pair">
        <label>
          {t("الاسم العربي", "Arabic name")}
          <input
            required
            name="new-ar"
            dir="rtl"
            maxlength={28}
            value={names.ar}
            onInput={(e) => setNames({ ...names, ar: e.currentTarget.value })}
          />
        </label>
        <label>
          {t("الاسم الإنكليزي", "English name")}
          <input
            required
            name="new-en"
            dir="ltr"
            maxlength={28}
            value={names.en}
            onInput={(e) => setNames({ ...names, en: e.currentTarget.value })}
          />
        </label>
        <label>
          {t("العرض (سم)", "Width (cm)")}
          <input type="number" name="width" min="30" max="500" required defaultValue="160" />
        </label>
        <label>
          {t("طول اللفّة (م)", "Roll (metres)")}
          <input type="number" name="metres" min="2" max="500" required defaultValue="30" />
        </label>
        <label>
          {t("مفرّق / متر", "Retail / m")}
          <input type="number" name="retail" min="1" max="10000000" required defaultValue="310" />
        </label>
        <label>
          {t("جملة / متر", "Wholesale / m")}
          <input type="number" name="wholesale" min="1" max="10000000" required defaultValue="240" />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      <button type="submit" class="studio-primary" disabled={busy || (hasLemon && !photo)}>
        <Icon name="plus" size={19} />
        {busy ? t("تجهيز الصورة…", "Preparing image…") : t("أضف إلى التشكيلة", "Add to collection")}
      </button>
      <small>
        {t(
          "يُجهّز المعرض صفحة القماش والنقشة والطلب السريع وإعلاناً من البيانات نفسها.",
          "One entry creates the product page, swatch, order row and campaign.",
        )}
      </small>
    </form>
  )
}
export function Editor({
  vm,
  setPath,
  panel,
  setPanel,
}: Props & { panel: Panel; setPanel: (key: Panel) => void }) {
  const { t } = vm
  const choose = (key: Panel) => {
    setPanel(key)
    setPath(
      pathFor(
        vm.lang,
        key === "prices" ? productPath(vm.store.lead.items[0]) : key === "add" ? "fabric" : "",
      ),
    )
  }
  return (
    <>
      <h1>{t("عدّل أمام العميل", "Make a live change")}</h1>
      <div class="segmented editor-tabs">
        <button aria-pressed={panel === "brand"} onClick={() => choose("brand")}>
          {t("المتجر", "Shop")}
        </button>
        <button aria-pressed={panel === "prices"} onClick={() => choose("prices")}>
          {t("السعر", "Price")}
        </button>
        <button aria-pressed={panel === "add"} onClick={() => choose("add")}>
          {t("نقشة جديدة", "New print")}
        </button>
      </div>
      {panel === "brand" && <Identity vm={vm} setPath={setPath} />}
      {panel === "prices" && <Prices vm={vm} setPath={setPath} />}
      {panel === "add" && <AddFabric vm={vm} setPath={setPath} />}
    </>
  )
}
