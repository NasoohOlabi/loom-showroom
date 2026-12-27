import { useEffect, useRef, useState } from "preact/hooks"
import { money, photoId, type Design } from "../catalog"
import { campaignPath, pathFor } from "../routes"
import { lookup } from "../media"
import { clipboard } from "../client/helpers"
import { Icon } from "../view/icons"
import { download, type ViewModel } from "./data"
import { Direct } from "./qr"
import { makeArtwork, type Placement } from "./poster"

function caption(vm: ViewModel, design: Design, placement: Placement) {
  const { t, lang, kit } = vm
  const p = design.items[0],
    price = p.variants[0]
  const lead = t(
    "قماش " + design.name.ar + " من " + kit.edition.brand.ar + "، عرض " + price.size + " سم.",
    design.name.en + " cotton by " + kit.edition.brand.en + ", " + price.size + " cm wide.",
  )
  const per = t(
    "المتر بالجملة " + money(price.wholesale, lang) + " بلفّة طولها " + p.pack + " م.",
    money(price.wholesale, lang) + " per metre on a full " + p.pack + " m roll.",
  )
  const item = design.items[1]
  const retail = t(
    "للقصّ بالمتر " + money(price.retail, lang) + ".",
    "Cut to length for " + money(price.retail, lang) + " per metre.",
  )
  const CTA = t(
    "افتح النقشة، اختار الكمية وجهّز طلبك على واتساب.",
    "Open the print, choose a quantity and prepare your WhatsApp inquiry.",
  )
  const code = t("رمز القماش ", "Fabric code ") + p.code
  if (placement === "story") return [lead, per, CTA].join("\n")
  if (placement === "counter")
    return [
      lead,
      code,
      per,
      retail,
      vm.dirty || !vm.origin
        ? t("اسألنا عن القياسات.", "Ask us about sizes.")
        : t("امسح الرمز لتشوف القياسات.", "Scan to see the sizes."),
    ].join("\n")
  const invite = item
    ? t("عجبتك النقشة؟ شوفها كمان على القطع الجاهزة.", "See how the same design looks on finished pieces.")
    : ""
  return [lead, per, retail, invite, CTA, code].filter(Boolean).join("\n")
}

export type CampaignSession = {
  id?: string
  placement?: Placement
  edit?: { source: string; content: string }
}

export function Campaign({ vm, memory }: { vm: ViewModel; memory: CampaignSession }) {
  const { store, t, lang, images } = vm
  const [id, setId] = useState(memory.id ?? store.lead.id)
  const [placement, setPlacement] = useState<Placement>(memory.placement ?? "post")
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(false)
  const [edit, setEdit] = useState(memory.edit)
  const canvas = useRef<HTMLCanvasElement>(null)
  const selected = store.prints.find((d) => d.id === id) ?? store.lead
  const p = selected.items[0],
    v = p.variants[0]
  const path = pathFor(lang, campaignPath(selected)) + "?via=" + placement
  const published = vm.dirty || !vm.origin ? "" : vm.origin + path
  const art = lookup(images.photos, photoId(p))
  const source = art.sources.at(-1)?.url || art.src
  const brand = vm.kit.edition.brand[lang]
  const line = t(
    "عرض " + v.size + " سم  ·  لفّة " + p.pack + " م",
    v.size + " cm wide   ·   " + p.pack + " m roll",
  )
  const heading = selected.name[lang]
  const ink = vm.kit.edition.ink
  const text =
    caption(vm, selected, placement) + (published && placement !== "counter" ? "\n" + published : "")
  const copy = edit?.source === text ? edit.content : text
  useEffect(() => {
    memory.id = id
    memory.placement = placement
    if (edit) memory.edit = edit
  }, [memory, id, placement, edit])
  useEffect(() => {
    const controller = new AbortController()
    setReady(false)
    setError(false)
    if (canvas.current) {
      void makeArtwork(
        canvas.current,
        {
          source,
          fallback: art.src,
          language: lang,
          brand,
          ink,
          headline: heading,
          line,
          price: v.wholesale,
          sku: p.code,
          placement,
          link: published,
        },
        controller.signal,
      )
        .then(() => {
          if (!controller.signal.aborted) setReady(true)
        })
        .catch(() => {
          if (!controller.signal.aborted) setError(true)
        })
    }
    return () => controller.abort()
  }, [source, art.src, lang, brand, ink, heading, line, placement, published, p, v])
  const exportImage = () =>
    canvas.current?.toBlob((blob) => {
      if (blob) download(blob, selected.id + "-" + placement + "-" + lang + ".png")
      else setError(true)
    }, "image/png")
  return (
    <section class="campaign-desk">
      <div class="campaign-copy">
        <h1>{t("من المنشور إلى الطلب", "From post to order")}</h1>
        <p>
          {t(
            "اختر نقشة ليتغيّر الإعلان ونص المنشور وصفحة الطلب معاً.",
            "Pick a print to update its artwork, caption and landing page together.",
          )}
        </p>
        <div class="editor-fields">
          <label>
            {t("نقشة الحملة", "Campaign print")}
            <select name="advert" value={selected.id} onChange={(e) => setId(e.currentTarget.value)}>
              {store.prints.map((d) => (
                <option value={d.id}>{d.name[lang]}</option>
              ))}
            </select>
          </label>
          <div class="segmented">
            <button aria-pressed={placement === "post"} onClick={() => setPlacement("post")}>
              {t("منشور", "Post")} 4:5
            </button>
            <button aria-pressed={placement === "story"} onClick={() => setPlacement("story")}>
              {t("قصة", "Story")} 9:16
            </button>
            <button aria-pressed={placement === "counter"} onClick={() => setPlacement("counter")}>
              {t("بطاقة", "Card")} 1:1
            </button>
          </div>
          <label>
            {t("نص قابل للتعديل", "Editable caption")}
            <textarea
              name="caption"
              dir="auto"
              rows={6}
              value={copy}
              onInput={(e) => setEdit({ source: text, content: e.currentTarget.value })}
            />
          </label>
          <div class="campaign-buttons">
            <button class="studio-primary" onClick={() => vm.go(path)}>
              {t("جرّب مسار الزبون", "Try the buyer journey")} <Icon name="arrow" size={18} />
            </button>
            <button
              class="studio-secondary"
              onClick={async () => {
                const ok = await clipboard(copy)
                vm.notice(
                  ok
                    ? t("نُسخ النص", "Caption copied")
                    : t("حدّد النص وانسخه يدوياً.", "Select the text to copy it."),
                )
              }}
            >
              <Icon name="copy" size={17} />
              {t("نسخ النص", "Copy text")}
            </button>
          </div>
        </div>
        <Direct vm={vm} path={path} />
      </div>
      <div class="campaign-art">
        <canvas ref={canvas} aria-label={t("معاينة الإعلان", "Artwork preview")} />
        <button class="studio-secondary" disabled={!ready} onClick={exportImage}>
          <Icon name="download" size={18} />
          {t("تنزيل التصميم", "Download artwork")} PNG
        </button>
        {error && (
          <span role="alert">
            {t("تعذّر تجهيز الصورة، جرّب صورة أخرى.", "Could not prepare the image. Try another print.")}
          </span>
        )}
      </div>
    </section>
  )
}
