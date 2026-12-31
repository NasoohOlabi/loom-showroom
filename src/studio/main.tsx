import { render } from "preact"
import { useEffect, useMemo, useRef, useState } from "preact/hooks"
import type { Locale } from "../catalog"
import { get, storage } from "../client/helpers"
import { entrances, makeStore, type Entrance } from "../edition"
import { readKit, serialize, withAdditions, type Kit } from "../kit"
import { pathFor } from "../routes"
import { Blossom, Icon } from "../view/icons"
import { Campaign, type CampaignSession } from "./campaign"
import { CostsDesk, emptyCosts } from "./costs"
import { download, type Payload, type ViewModel } from "./data"
import { Editor, type Panel } from "./editor"
import { ShopPreview, type Device } from "./preview"
import { Direct } from "./qr"
import { Review } from "./review"

const payload: Payload = JSON.parse(get(document, "#payload").textContent || "{}")
const base = payload.defaults
const snapshot = serialize(base)
const file = location.protocol === "file:"
const origin = file ? payload.origin : location.origin
const prefix = "nawla.preview."
const cache = storage("localStorage", prefix)
const session = storage("sessionStorage", prefix)
const initial: Locale = document.documentElement.lang === "en" ? "en" : "ar"

function restore() {
  const saved = cache.read("kit")
  if (!saved) return base
  try {
    return readKit(saved)
  } catch {
    return base
  }
}
function section() {
  const hash = location.hash.slice(1)
  if (hash.startsWith("!/") && !hash.startsWith("!//")) return "full"
  return hash === "edit" || hash === "cost" || hash === "campaign" ? hash : "designs"
}

function Designs({ vm, path, setPath }: { vm: ViewModel; path: string; setPath: (s: string) => void }) {
  const { lang, t } = vm
  const { kit } = vm
  const selected = kit.edition.entrance
  const clean =
    path
      .split("?")[0]
      ?.replace(/^\/(en\/)?/, "")
      .replace(/\/$/, "") || ""
  const viewed =
    clean === ""
      ? selected
      : clean === "showroom"
        ? "home"
        : clean === "order"
          ? "order"
          : clean === "prints" || clean.startsWith("prints/")
            ? "prints"
            : undefined
  const ideas = [
    {
      key: "home",
      slug: "showroom",
      description: t(
        "صورة كبيرة ومداخل للأقسام للزائر الجديد.",
        "An image-led welcome for first-time buyers.",
      ),
      icon: "grid",
    },
    {
      key: "prints",
      slug: "prints/pomegranate",
      description: t(
        "اختر نقشة وشاهدها على القماش والقطع الجاهزة.",
        "Choose a print and see it across products.",
      ),
      icon: "roll",
    },
    {
      key: "order",
      slug: "order",
      description: t(
        "للتاجر الذي يعرف الرموز ويريد تجهيز طلبيته.",
        "A compact list for buyers who know the codes.",
      ),
      icon: "list",
    },
  ] as const
  const feature = vm.store.prints.find((d) => clean === "prints/" + d.id)
  const keep = (entrance: Entrance) => {
    const featured = entrance === "prints" && feature ? feature.id : kit.edition.featured
    vm.update({ ...kit, edition: { ...kit.edition, entrance, featured } })
    setPath(pathFor(lang, ""))
    vm.notice(t("هذه هي الصفحة الأولى في المسوّدة.", "This is now the draft home page."))
  }
  return (
    <>
      <h1>{t("ثلاث طرق للتسوّق", "Three ways to shop")}</h1>
      <p>
        {t(
          "جرّب الواجهات بنفسك. تظل قائمة الطلب معك أينما تنقّلت.",
          "Try each view. Your order follows you between them.",
        )}
      </p>
      <div class="directions">
        {ideas.map(({ key, slug, description, icon }) => {
          const url = pathFor(lang, selected === key ? "" : slug)
          return (
            <button aria-pressed={viewed === key} onClick={() => setPath(url)}>
              <Icon name={icon} size={24} />
              <span>
                <strong>{entrances[key][lang]}</strong>
                <small>{description}</small>
              </span>
              <Icon name="arrow" size={18} />
            </button>
          )
        })}
      </div>
      <div class="pick-home">
        {viewed && (viewed !== selected || (feature && feature.id !== kit.edition.featured)) ? (
          <button class="studio-link" onClick={() => keep(viewed)}>
            <Icon name="check" size={16} />
            {t("اجعلها الصفحة الرئيسية", "Set as home page")}
          </button>
        ) : (
          <span>
            {t("الصفحة الرئيسية", "Home page")} · <strong>{entrances[selected][lang]}</strong>
          </span>
        )}
      </div>
      <Direct path={path} vm={vm} />
    </>
  )
}
function App() {
  const [lang, setLang] = useState(initial)
  const [tab, setTab] = useState(section)
  const returnTo = useRef(tab === "full" ? "designs" : tab)
  const [kit, setKit] = useState(restore)
  const [costs, setCosts] = useState(emptyCosts)
  // Keep the selected artwork and caption when returning from a rehearsal.
  // Rebuild them whenever the collection or a price changes.
  const campaign = useMemo<CampaignSession>(() => ({}), [kit])
  const [last, setLast] = useState<Kit | null>(null)
  const [saved, setSaved] = useState(true)
  const [path, setPath] = useState(pathFor(initial, ""))
  const [fullPath, setFullPath] = useState(location.hash.slice(2))
  const [device, setDevice] = useState<Device>(window.innerWidth < 1040 ? "phone" : "wide")
  const [panel, setPanel] = useState<Panel>("brand")
  const [notification, notice] = useState("")
  const [revision, setRevision] = useState(0)
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en)
  const store = useMemo(() => makeStore(kit.edition), [kit])
  const images = useMemo(() => withAdditions(payload.images, kit), [kit])
  const dirty = useMemo(() => serialize(kit) !== snapshot, [kit])
  const screen = tab === "designs" || tab === "edit"
  const title = t("استوديو العرض", "Pitch studio")
  const bar = [
    ["designs", t("التصاميم", "Designs")],
    ["edit", t("تعديل مباشر", "Live edit")],
    ["campaign", t("الحملة", "Campaign")],
    ["cost", t("التكلفة", "Costs")],
  ] as const
  const go = (url: string) => {
    if (tab !== "full") returnTo.current = tab
    location.hash = "!" + url
  }
  useEffect(() => {
    function navigate() {
      const current = section()
      setTab(current)
      if (current === "full") setFullPath(location.hash.slice(2))
      window.scrollTo(0, 0)
    }
    window.addEventListener("hashchange", navigate)
    return () => window.removeEventListener("hashchange", navigate)
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr"
    document.title = title + " · " + kit.edition.brand[lang]
  }, [lang, title, kit])
  useEffect(() => {
    if (!notification) return
    const id = setTimeout(() => notice(""), 4000)
    return () => clearTimeout(id)
  }, [notification])
  const changeLanguage = () => {
    const next = lang === "ar" ? "en" : "ar"
    setLang(next)
    setPath((s) => (next === "ar" ? "/" : "/en/") + s.replace(/^\/(en\/)?/, ""))
    if (!file) history.replaceState(null, "", pathFor(next, "studio") + location.hash)
  }
  const update = (next: Kit) => {
    if (kit.edition.mode !== next.edition.mode) cache.write("mode", next.edition.mode)
    setLast(kit)
    setKit(next)
    setSaved(
      cache.write("kit", serialize(next) === snapshot ? null : { ...next.edition, uploads: next.uploads }),
    )
  }
  const loadEdition = (next: Kit) => {
    update(next)
    setPanel("brand")
    setPath(pathFor(lang, ""))
    setRevision((r) => r + 1)
    cache.write("mode", next.edition.mode)
  }
  const openFile = async (item?: File) => {
    if (!item) return
    try {
      if (item.size > 13000000) throw Error("Oversized file")
      const next = readKit(JSON.parse(await item.text()))
      await Promise.all(
        Object.values(next.uploads).map((src) => {
          const image = new Image()
          image.src = src
          return image.decode()
        }),
      )
      loadEdition(next)
      notice(t("فُتح الملف في المعاينة", "File opened in preview"))
    } catch {
      notice(
        t("تعذّر فتح الملف. تحقّق من البيانات والصور.", "Could not open this file. Check its data and images."),
      )
    }
  }
  const resetOrder = () => {
    cache.write("mode", kit.edition.mode)
    cache.write("order", [])
    cache.write("favourites", [])
    session.write("campaign", null)
    setRevision((r) => r + 1)
    notice(t("بدأت جلسة تسوّق جديدة", "Started a fresh shopping session"))
  }
  const vm: ViewModel = { lang, t, kit, base, store, images, origin, dirty, notice, update, go }
  if (tab === "full")
    return (
      <main class="full">
        <div class="full-bar">
          <a href={"#" + returnTo.current}>
            <Icon name="back" size={18} />
            {t("العودة للاستوديو", "Back to studio")}
          </a>
          <span>{dirty ? t("مسوّدة محلية", "Local draft") : t("معاينة المتجر", "Shop preview")}</span>
          <button onClick={() => go(pathFor(lang, ""))}>{t("الرئيسية", "Home")}</button>
        </div>
        <ShopPreview vm={vm} path={fullPath} styles={payload.styles} device="full" navigate={go} />
      </main>
    )
  return (
    <>
      <header class="studio-header">
        <a href="#designs" class="studio-logo">
          <Blossom size={35} />
          {title}
        </a>
        <nav aria-label={title}>
          {bar.map(([key, label]) => (
            <a href={"#" + key} aria-current={tab === key ? "page" : undefined}>
              {label}
            </a>
          ))}
        </nav>
        <div class="studio-utilities">
          <button class="studio-language" onClick={changeLanguage}>
            <Icon name="globe" size={17} />
            {t("English", "عربي")}
          </button>
          {file ? (
            <span class="offline">{t("دون اتصال", "Offline")}</span>
          ) : (
            <a class="shop-link" href={pathFor(lang, "")}>
              {t("المتجر", "View shop")}
              <Icon name="arrow" size={17} />
            </a>
          )}
        </div>
      </header>
      <main>
        {screen && (
          <div class="stage">
            <section class="sidebar">
              <div class="tools" key={revision}>
                {tab === "edit" ? (
                  <Editor vm={vm} setPath={setPath} panel={panel} setPanel={setPanel} />
                ) : (
                  <Designs vm={vm} path={path} setPath={setPath} />
                )}
              </div>
              <div class="file-tools">
                <Review vm={vm} />
                <div class="save-state" data-modified={dirty}>
                  <span>
                    {dirty
                      ? saved
                        ? t("مسوّدة محفوظة على جهازك", "Draft saved on this device")
                        : t("المسوّدة مؤقتة. صدّرها الآن.", "Temporary draft. Export to keep it.")
                      : t("النسخة الأصلية", "Original version")}
                  </span>
                  {last && (
                    <button class="studio-link" onClick={() => loadEdition(last)}>
                      {t("تراجع", "Undo")}
                    </button>
                  )}
                </div>
                <div class="file-actions">
                  <button
                    onClick={() =>
                      download(
                        new Blob([serialize(kit)], { type: "application/json" }),
                        "ghabra-changes.json",
                      )
                    }
                  >
                    <Icon name="download" size={16} />
                    {t("تصدير", "Export")}
                  </button>
                  <label class="file-label">
                    <Icon name="share" size={16} />
                    {t("استيراد", "Import")}
                    <input
                      type="file"
                      name="kit"
                      accept=".json,application/json"
                      onChange={(e) => {
                        void openFile(e.currentTarget.files?.[0])
                        e.currentTarget.value = ""
                      }}
                    />
                  </label>
                  <button disabled={!dirty} onClick={() => loadEdition(base)}>
                    <Icon name="refresh" size={16} />
                    {t("استعادة الأصل", "Reset")}
                  </button>
                </div>
              </div>
            </section>
            <section class="canvas" aria-label={t("المعاينة", "Live preview")}>
              <div class="canvas-tools">
                <div class="segmented">
                  <button aria-pressed={device === "wide"} onClick={() => setDevice("wide")}>
                    {t("حاسوب", "Desktop")}
                  </button>
                  <button aria-pressed={device === "phone"} onClick={() => setDevice("phone")}>
                    {t("هاتف", "Phone")}
                  </button>
                </div>
                <button
                  class="fresh-session"
                  onClick={resetOrder}
                  title={t("مسح طلب المعاينة والمفضّلة", "Clear preview order and favourites")}
                >
                  <Icon name="refresh" size={16} />
                  {t("جلسة جديدة", "New session")}
                </button>
                <button class="studio-primary" onClick={() => go(path)}>
                  <Icon name="expand" size={17} />
                  {t("ملء الشاشة", "Full screen")}
                </button>
              </div>
              <ShopPreview
                key={revision}
                vm={vm}
                path={path}
                styles={payload.styles}
                device={device}
                navigate={setPath}
              />
            </section>
          </div>
        )}
        {tab === "campaign" && <Campaign vm={vm} memory={campaign} />}
        {tab === "cost" && <CostsDesk vm={vm} costs={costs} setCosts={setCosts} />}
      </main>
      <div class="snack" role="status" hidden={!notification}>
        {notification}
      </div>
    </>
  )
}

render(<App />, get(document, "#studio"))
