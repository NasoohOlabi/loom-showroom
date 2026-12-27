import { useMemo } from "preact/hooks"
import qrcode from "qrcode-generator"
import { Icon } from "../view/icons"
import { clipboard } from "../client/helpers"
import type { ViewModel } from "./data"

export function Code({ value }: { value: string }) {
  const src = useMemo(() => {
    const qr = qrcode(0, "M")
    qr.addData(value)
    qr.make()
    return qr.createDataURL(7, 28)
  }, [value])
  return <img class="qr" src={src} width={104} height={104} alt="" />
}
export function Direct({ vm, path }: { vm: ViewModel; path: string }) {
  const { t } = vm
  const url = vm.origin + path
  if (vm.dirty || !vm.origin)
    return (
      <p class="studio-note draft-note">
        {t(
          "معاينة محلية فقط. احفظ ملف التغييرات لمشاركته مع الفريق قبل النشر.",
          "Local preview. Export the changes for your team before publishing.",
        )}
      </p>
    )
  const copy = async () => {
    const ok = await clipboard(url)
    vm.notice(ok ? t("نُسخ الرابط", "Link copied") : url)
  }
  return (
    <div class="direct">
      <Code value={url} />
      <div>
        <strong>{t("جرّبه على هاتفك", "Try it on your phone")}</strong>
        <a href={url} class="direct-url" dir="ltr" target="_blank" rel="noopener">
          {url.replace(/^https?:\/\//, "")}
        </a>
        <button onClick={copy} class="studio-link">
          <Icon name="copy" size={16} />
          {t("نسخ الرابط", "Copy link")}
        </button>
      </div>
    </div>
  )
}
