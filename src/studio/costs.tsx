import { Icon } from "../view/icons"
import type { ViewModel } from "./data"

export type Costs = { domain: number; workspace: number; support: number; advertising: number }
export const monthly = (c: Costs) => c.domain / 12 + c.workspace + c.support + c.advertising
const usd = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n)
export const emptyCosts: Costs = { domain: 0, workspace: 0, support: 0, advertising: 0 }
export function CostsDesk({
  vm,
  costs,
  setCosts,
}: {
  vm: ViewModel
  costs: Costs
  setCosts: (next: Costs) => void
}) {
  const { t } = vm
  const field = (key: keyof Costs, label: string) => (
    <label>
      {label}
      <input
        type="number"
        dir="ltr"
        name={key}
        min="0"
        max="1000000"
        step="0.01"
        placeholder="0.00"
        defaultValue={costs[key] || ""}
        inputMode="decimal"
        onInput={(e) => {
          const val = e.currentTarget.valueAsNumber
          setCosts({
            ...costs,
            [key]: Number.isFinite(val) ? Math.max(0, Math.min(Math.round(val * 100) / 100, 1000000)) : 0,
          })
        }}
        onBlur={(e) => {
          e.currentTarget.value = costs[key] ? String(costs[key]) : ""
        }}
      />
    </label>
  )
  return (
    <section class="cost-desk">
      <div class="cost-model">
        <h1>{t("كم يكلّف تشغيل المتجر؟", "What does the shop cost to run?")}</h1>
        <p>
          {t(
            "تقدير بالدولار للتشغيل بعد التسليم. أدخل تكاليفك الفعلية واترك ما لا تحتاجه فارغاً.",
            "Estimate monthly operating costs in USD after delivery. Enter your costs and leave unused items blank.",
          )}
        </p>
        <div class="cost-total">
          <span>{t("تقدير شهري", "Monthly estimate")}</span>
          <output dir="ltr">{usd(monthly(costs))}</output>
          <span>
            {t("سنوياً ", "Per year ")} <bdi>{usd(monthly(costs) * 12)}</bdi>
          </span>
          {costs.advertising > 0 && (
            <span class="cost-split">
              {t("التشغيل دون الإعلان", "Monthly costs excluding ads")}{" "}
              <bdi>{usd(monthly(costs) - costs.advertising)}</bdi>
            </span>
          )}
        </div>
        <form
          class="editor-fields cost-grid"
          onSubmit={(e) => e.preventDefault()}
          onReset={() => setCosts(emptyCosts)}
        >
          {field("domain", t("النطاق الخاص سنوياً", "Custom domain per year"))}
          {field("workspace", t("حصة الاشتراك شهرياً", "Plan share per month"))}
          {field("support", t("الدعم والتحديثات شهرياً", "Support per month"))}
          {field("advertising", t("ميزانية الإعلان شهرياً", "Ads per month"))}
          <button
            type="reset"
            class="studio-link"
            onClick={(e) => {
              const form = e.currentTarget.form
              if (form) for (const field of form.querySelectorAll("input")) field.defaultValue = ""
            }}
          >
            <Icon name="refresh" size={16} />
            {t("تصفير التقدير", "Clear estimate")}
          </button>
        </form>
        <p class="studio-note">
          {t(
            "الصفر يفترض استخدام رابط Railway المضمّن، وعدم تخصيص حصة اشتراك أو مصاريف أخرى. لا يشمل التقدير بناء الموقع أو التصوير أو الضرائب.",
            "Zero assumes the included Railway address and no allocated subscription or other costs. Development, photography and taxes are excluded.",
          )}
        </p>
      </div>
      <div class="why-cost">
        <h2>{t("ما الذي ندفع مقابله؟", "Where the money goes")}</h2>
        <ul>
          <li>
            <Icon name="check" />
            <div>
              <h3>{t("استضافة الصفحات", "Page hosting")}</h3>
              <p>
                {t(
                  "يقدّم Railway Websites الصفحات الثابتة مجاناً من شبكة التوزيع، من دون خادم يعمل باستمرار. قد يكون لمساحة العمل اشتراك مستقل.",
                  "Railway Websites serves static pages from its CDN at no charge, with no always-on server. The workspace may carry a separate subscription.",
                )}
              </p>
              <a target="_blank" rel="noopener" href="https://docs.railway.com/websites">
                {t("شروط الاستضافة", "Hosting terms")}
              </a>
              <a target="_blank" rel="noopener" href="https://docs.railway.com/pricing">
                {t("الاشتراكات", "Plan pricing")}
              </a>
            </div>
          </li>
          <li>
            <Icon name="check" />
            <div>
              <h3>{t("قائمة الطلب", "Order list")}</h3>
              <p>
                {t(
                  "يحسب جهاز الزبون الكميات والأسعار. لا يحتاج هذا المتجر إلى خادم للطلبات أو قاعدة بيانات. يؤكّد البائع المخزون والشحن يدوياً.",
                  "The buyer’s device calculates quantities and prices. The shop needs no order server or database. A person confirms stock and delivery.",
                )}
              </p>
            </div>
          </li>
          <li>
            <Icon name="check" />
            <div>
              <h3>{t("المتابعة على واتساب", "WhatsApp follow-up")}</h3>
              <p>
                {t(
                  "هذه معاينة قابلة للنسخ بلا إرسال، ولا تتضمن خدمة رسائل مدفوعة. للمراسلات الآلية أو الدفع أو ربط المخزون متطلبات وتكاليف تُقيّم بشكل مستقل.",
                  "The copyable preview sends nothing and uses no paid messaging service. Automation, payments and stock sync would need separate scoping and pricing.",
                )}
              </p>
            </div>
          </li>
        </ul>
        <div class="handoff">
          <strong>{t("تعديل واحد لكل الواجهات", "One change across all views")}</strong>
          <p>
            {t(
              "جرّب التغيير، ثم صدّر ملفاً واحداً. يراجع الفريق الأسعار والصور ويختبر النسختين قبل نشر إصدار جديد.",
              "Try a change and export one file. The team reviews prices and images and tests both languages before release.",
            )}
          </p>
          <a href="#edit">
            {t("جرّب التعديل", "Try an edit")} <Icon name="arrow" size={17} />
          </a>
        </div>
      </div>
    </section>
  )
}
