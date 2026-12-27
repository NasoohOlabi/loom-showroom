import { useState } from "preact/hooks"
import { cutOrder, cuts, money, sizeText, type Cut } from "../catalog"
import { pathFor } from "../routes"
import { Icon } from "../view/icons"
import { type ViewModel } from "./data"
import { adjustments } from "./pricing"

export function Batch({ vm, setPath }: { vm: ViewModel; setPath: (path: string) => void }) {
  const { t, store, kit, lang } = vm
  const [cut, setCut] = useState<Cut | "all">("roll")
  const [change, setChange] = useState("10")
  const plan = adjustments(store, cut, Number(change))
  return (
    <form
      class="editor-fields"
      onSubmit={(e) => {
        e.preventDefault()
        if (!plan) return
        vm.update({ ...kit, edition: { ...kit.edition, rates: plan.rates } })
        setPath(pathFor(lang, "order") + (cut === "all" ? "" : "?category=" + cut))
        setChange("")
        vm.notice(
          t(
            "تحدّثت الأسعار في المسوّدة. راجعها مع الفريق.",
            "Draft prices updated. Review the changes with your team.",
          ),
        )
      }}
    >
      <label>
        {t("القسم", "Category")}
        <select
          value={cut}
          name="batch-cut"
          onChange={(e) => {
            const choice = cutOrder.find((c) => c === e.currentTarget.value)
            setCut(choice ?? "all")
          }}
        >
          {cutOrder
            .filter((c) => store.products.some((p) => p.cut === c))
            .map((c) => (
              <option value={c}>{cuts[c].nav[lang]}</option>
            ))}
          <option value="all">{t("كل الأقسام", "All categories")}</option>
        </select>
      </label>
      <label>
        {t("التغيير بالنسبة المئوية", "Percentage change")} (%)
        <input
          type="number"
          dir="ltr"
          name="percent"
          required
          value={change}
          step="1"
          min="-90"
          max="500"
          placeholder="10"
          onInput={(e) => setChange(e.currentTarget.value)}
        />
      </label>
      <small>
        {t(
          "اكتب 10 للزيادة أو ‎-10 للتخفيض. تتغيّر أسعار الجملة والمفرّق معاً، ويُقرّب سعر الوحدة إلى أقرب ليرة.",
          "Enter 10 to raise prices or -10 to lower them. Both wholesale and retail unit rates round to the nearest pound.",
        )}
      </small>
      {plan ? (
        <div class="bulk-preview">
          <strong>
            {t("عدد القياسات المتأثرة", "Sizes affected")} · {plan.changes.length}
          </strong>
          <small>{t("أمثلة لسعر الجملة للوحدة", "Sample wholesale unit prices")}</small>
          {plan.changes.slice(0, 3).map(({ before, after, item }) => (
            <div>
              <span>
                <bdi>{item.code}</bdi> · <bdi>{sizeText(item.cut, after.size, lang)}</bdi>
              </span>
              <bdi>{money(before.wholesale, lang)}</bdi>
              <Icon name="arrow" size={14} />
              <bdi>{money(after.wholesale, lang)}</bdi>
            </div>
          ))}
        </div>
      ) : change ? (
        <p role="alert">
          {t(
            "أدخل نسبة صحيحة بين ‎-90 و500. تأكّد من بقاء أسعار الوحدة ضمن الحدود.",
            "Enter a non-zero whole percentage from -90 to 500. Check the resulting unit prices.",
          )}
        </p>
      ) : null}
      <button class="studio-primary" type="submit" disabled={!plan}>
        {t("طبّق على المسوّدة", "Apply to draft")}
      </button>
    </form>
  )
}
