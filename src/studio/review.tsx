import { useMemo, useRef } from "preact/hooks"
import { modeName, money, sizeText } from "../catalog"
import { entrances, inks, makeStore } from "../edition"
import { serialize } from "../kit"
import { routes } from "../routes"
import { Icon } from "../view/icons"
import { download, type ViewModel } from "./data"

export type Change = { field: string; before: string; after: string }
export function changeList({ lang, t, base, kit, store }: ViewModel) {
  const prior = makeStore(base.edition)
  const a = base.edition,
    b = kit.edition
  const rows: Change[] = []
  const compare = (field: string, before: string, after: string) => {
    if (before !== after) rows.push({ field, before, after })
  }
  compare(t("الاسم العربي", "Arabic name"), a.brand.ar, b.brand.ar)
  compare(t("الاسم الإنكليزي", "English name"), a.brand.en, b.brand.en)
  compare(t("لون المتجر", "Shop colour"), inks[a.ink].label[lang], inks[b.ink].label[lang])
  compare(t("الصفحة الرئيسية", "Home page"), entrances[a.entrance][lang], entrances[b.entrance][lang])
  compare(t("النقشة الأولى", "Featured print"), prior.lead.name[lang], store.lead.name[lang])
  compare(t("أسعار أول زيارة", "First visit"), modeName[a.mode][lang], modeName[b.mode][lang])
  const shown = (show: boolean) => (show ? t("ظاهر", "Visible") : t("مخفي", "Hidden"))
  compare(t("ملابس البيت", "Homewear"), shown(a.homewear), shown(b.homewear))
  const ids = new Set([...a.extras, ...b.extras].map((f) => f.number))
  const none = t("غير موجود", "Absent")
  for (const id of ids) {
    const detail = (s: typeof a) => {
      const f = s.extras.find((f) => f.number === id)
      return f
        ? f.name.ar + " / " + f.name.en + " · " + f.width + t(" سم", " cm") + " × " + f.metres + t(" م", " m")
        : none
    }
    compare("F-" + id, detail(a), detail(b))
    const key = "fabric-" + id
    if (
      a.extras.some((f) => f.number === id) &&
      b.extras.some((f) => f.number === id) &&
      base.uploads[key] !== kit.uploads[key]
    ) {
      compare(
        "F-" + id + " · " + t("الصورة", "Photo"),
        t("الصورة السابقة", "Original image"),
        t("صورة جديدة", "New image"),
      )
    }
  }
  for (const item of store.products) {
    const prev = prior.products.find((p) => p.code === item.code)
    if (!prev && item.cut === "set") continue
    for (const v of item.variants) {
      const was = prev?.variants.find((s) => s.size === v.size)
      for (const mode of ["retail", "wholesale"] as const) {
        const label = [item.code, sizeText(item.cut, v.size, lang), modeName[mode][lang]].join(" · ")
        compare(label, was ? money(was[mode], lang) : none, money(v[mode], lang))
      }
    }
  }
  return rows
}

export function Review({ vm }: { vm: ViewModel }) {
  const { t, store, kit } = vm
  const rows = useMemo(() => changeList(vm), [vm.kit, vm.base, vm.lang, vm.store])
  const dialog = useRef<HTMLDialogElement>(null)
  const summary = [
    store.prints.length + " " + t("نقشات", "prints"),
    store.products.length + " " + t("منتجاً", "products"),
    routes(store).size * 2 + " " + t("صفحة باللغتين", "pages across both languages"),
  ].join("   ·   ")
  const steps = [
    [
      t("صاحب المحل", "Shop owner"),
      t(
        "يراجع سعر المتر وطول اللفّة ومحتوى الربطة ويعتمد الصور.",
        "Check unit prices, roll lengths, pack contents and photos.",
      ),
    ],
    [
      t("فريق المحتوى", "Content team"),
      t(
        "يدقّق أسماء النقشات ونص الحملة بالعربية والإنكليزية.",
        "Review print names and campaign copy in Arabic and English.",
      ),
    ],
    [
      t("فريق التطوير", "Developers"),
      t(
        "يبني النسخة من ملف التغييرات ويختبر الطلب على الهاتف ثم ينشرها ويتحقّق من الروابط.",
        "Build from the exported file, test a phone order, release and verify the live links.",
      ),
    ],
  ] as const
  const exportChanges = () =>
    download(new Blob([serialize(kit)], { type: "application/json" }), "ghabra-changes.json")
  const exportText = () => {
    const lines = [
      kit.edition.brand[vm.lang] + " · " + t("مراجعة التغييرات", "Release review"),
      summary,
      "",
      ...rows.map((r) => r.field + " — " + r.before + (vm.lang === "ar" ? " ← " : " → ") + r.after),
      "",
      ...steps.map(([role, detail]) => role + " — " + detail),
    ]
    download(
      new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/plain;charset=utf-8" }),
      "ghabra-review-" + vm.lang + ".txt",
    )
  }
  return (
    <>
      <button class="review-open" onClick={() => dialog.current?.showModal()}>
        <Icon name="list" size={17} />
        {t("مراجعة التغييرات مع الفريق", "Review with the team")}
        {rows.length > 0 && <bdi>{rows.length}</bdi>}
      </button>
      <dialog ref={dialog} class="review-panel" aria-labelledby="team-heading">
        <div class="review-heading">
          <h2 id="team-heading">{t("جاهز للمراجعة", "Ready for review")}</h2>
          <button onClick={() => dialog.current?.close()} aria-label={t("إغلاق", "Close")}>
            <Icon name="close" />
          </button>
        </div>
        <p class="review-count">{summary}</p>
        {rows.length > 0 ? (
          <table>
            <thead>
              <tr>
                <th>{t("التعديل", "Change")}</th>
                <th>{t("الأصل", "Original")}</th>
                <th>{t("المسوّدة", "Draft")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr>
                  <th scope="row">
                    <bdi>{r.field}</bdi>
                  </th>
                  <td>
                    <bdi>{r.before}</bdi>
                  </td>
                  <td>
                    <bdi>{r.after}</bdi>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>
            {t(
              "لا توجد تغييرات ظاهرة بعد. جرّب تعديل سعر أو إضافة نقشة.",
              "No visible changes yet. Try changing a price or adding a print.",
            )}
          </p>
        )}
        <ol>
          {steps.map(([title, detail]) => (
            <li>
              <strong>{title}</strong>
              <p>{detail}</p>
            </li>
          ))}
        </ol>
        <div class="review-actions">
          <button class="studio-primary" onClick={exportChanges}>
            <Icon name="download" size={16} />
            {t("ملف التغييرات", "Export changes")} JSON
          </button>
          <button class="studio-secondary" onClick={exportText}>
            {t("ملخّص للمراجعة", "Review notes")} TXT
          </button>
        </div>
        <p class="studio-note">
          {t(
            "التصدير يحفظ ملفاً على جهازك. لا يُرسل شيئاً للفريق ولا يغيّر المتجر المنشور.",
            "Exports stay on your device. They do not contact the team or change the live shop.",
          )}
        </p>
      </dialog>
    </>
  )
}
