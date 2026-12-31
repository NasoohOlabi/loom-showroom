import type { ComponentChildren } from "preact"
import {
  cuts,
  modeName,
  modes,
  money,
  packText,
  photoId,
  sizeText,
  itemName,
  type Product,
  type Design,
} from "../catalog"
import { href, local, printPath, productPath, currentPath, type Context } from "../routes"
import { lookup, sources } from "../media"
import { maxCount, quantityLabel, rateLabel, unitCount } from "../order"
import { Blossom, Icon, type IconName } from "./icons"

export type View = { c: Context }
type PhotoProps = View & {
  name: string
  alt: string
  sizes: string
  priority?: boolean
  cls?: string
  cap?: number
  mobile?: string
  deferPhoto?: boolean
}
export function Photo({ c, name, alt, sizes, priority, cls, cap, mobile, deferPhoto }: PhotoProps) {
  const img = lookup(c.images.photos, name)
  const phone = mobile && lookup(c.images.photos, mobile)
  const srcset = sources(img, cap)
  const picture = (
    <picture class={cls}>
      {phone && (
        <>
          {phone.sources.length > 0 && (
            <source
              type="image/avif"
              media="(max-width: 700px)"
              sizes="100vw"
              srcset={sources(phone, 860)}
              width={phone.width}
              height={phone.height}
            />
          )}
          <source media="(max-width: 700px)" srcset={phone.src} width={phone.width} height={phone.height} />
        </>
      )}
      {srcset && (
        <source
          type="image/avif"
          sizes={sizes}
          srcset={srcset}
          data-full={priority && cap === 760 ? sources(img) : undefined}
        />
      )}
      <img
        width={img.width}
        height={img.height}
        src={img.src}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        fetchpriority={priority ? "high" : "auto"}
      />
    </picture>
  )
  // Keep the main photograph visible to the preload scanner. For subsequent
  // rows load only near the viewport, with ordinary pictures for script-free visits.
  return deferPhoto && !c.meeting ? (
    <>
      <template data-photo>{picture}</template>
      <noscript>{picture}</noscript>
    </>
  ) : (
    picture
  )
}
export function Wordmark({ c }: View) {
  const name = c.store.edition.brand[c.language]
  return (
    <a class={"brand" + (name.length > 10 ? " long-name" : "")} href={href(c, "")} aria-label={name}>
      <Blossom />
      <span>{name}</span>
    </a>
  )
}
export function ToolsButton({
  icon,
  label,
  action,
  children,
}: {
  icon: IconName
  label: string
  action: string
  children?: ComponentChildren
}) {
  return (
    <button type="button" class="icon-btn" data-action={action} aria-label={label} title={label}>
      <Icon name={icon} />
      {children}
    </button>
  )
}
export function Switch({ c, compact = false }: View & { compact?: boolean }) {
  const t = local(c)
  return (
    <div
      class={"buy-mode js" + (compact ? " compact" : "")}
      role="group"
      aria-label={t("نوع الشراء", "Buying mode")}
    >
      {modes.map((m) => (
        <button type="button" data-mode={m} aria-pressed={c.store.edition.mode === m}>
          {modeName[m][c.language]}
        </button>
      ))}
    </div>
  )
}
export function Header({ c }: View) {
  const { language: l, page, store } = c
  const t = local(c)
  const pageLink = page.kind === "home" && store.edition.entrance !== "home" ? "showroom" : currentPath(page)
  const alternate = href(c, pageLink, l === "en" ? "ar" : "en")
  const products = (
    <a
      href={href(c, "catalog")}
      aria-current={
        pageLink === "catalog"
          ? "page"
          : page.kind === "catalog" || page.kind === "product"
            ? "location"
            : undefined
      }
    >
      <Icon name="grid" size={19} />
      {t("المنتجات", "Products")}
    </a>
  )
  const menuLinks = (
    <>
      {products}
      <a href={href(c, "prints")} aria-current={page.kind === "print" ? "location" : undefined}>
        {t("دليل النقشات", "Print room")}
      </a>
      <a href={href(c, "order")} aria-current={page.kind === "order" ? "page" : undefined}>
        {t("طلب سريع", "Quick order")}
      </a>
      <a href={href(c, "guide")} aria-current={page.kind === "guide" ? "page" : undefined}>
        {t("دليل الشراء", "Buying guide")}
      </a>
    </>
  )
  const savedLabel = t("المفضّلة", "Favourites")
  return (
    <>
      <a class="skip" href="#content">
        {t("انتقل للمحتوى", "Skip to content")}
      </a>
      <div class="topbar">
        <div class="wrap top-inner">
          <Switch c={c} compact />
          <a class="announcement" href={href(c, "guide")}>
            <span class="wide-note">{t("من دمشق ", "From Damascus ")}</span>
            <span class="mini-flower">
              <Blossom size={13} />
            </span>
            {t("الأسعار تجريبية", "Sample prices")}
            <span class="wide-note">{t(" بالليرة السورية", " in Syrian pounds")}</span>
          </a>
          <a class="language" data-language href={alternate} lang={t("en", "ar")} hrefLang={t("en", "ar")}>
            <Icon name="globe" size={16} />
            {t("English", "العربية")}
          </a>
        </div>
      </div>
      <header class="masthead">
        <div class="wrap head-inner">
          <div class="mobile-start">
            <ToolsButton icon="menu" action="menu" label={t("القائمة", "Open menu")} />
            <ToolsButton icon="search" action="search" label={t("بحث", "Search")} />
          </div>
          <nav class="full-nav" aria-label={t("القائمة الرئيسية", "Main navigation")}>
            {products}
          </nav>
          <Wordmark c={c} />
          <div class="utilities">
            <span class="desk-search js">
              <ToolsButton icon="search" action="search" label={t("بحث", "Search")} />
            </span>
            <a
              class="icon-btn js"
              href={href(c, "saved")}
              data-saved-link
              aria-label={savedLabel}
              title={savedLabel}
            >
              <Icon name="heart" />
              <span class="saved-dot" hidden />
            </a>
            <span class="js">
              <ToolsButton icon="bag" action="bag" label={t("قائمة الطلب", "Order list")}>
                <span class="bag-count" hidden>
                  0
                </span>
              </ToolsButton>
            </span>
          </div>
        </div>
      </header>
      <dialog id="menu" class="drawer" aria-labelledby="menu-title">
        <DialogTitle c={c} id="menu-title">
          {t("تسوّق", "Shop")}
        </DialogTitle>
        <nav class="mobile-nav">{menuLinks}</nav>
        <Switch c={c} />
      </dialog>
      <noscript>
        <div class="wrap plain-nav">
          {menuLinks}
          <p>
            {t(
              "يمكنك تصفّح التشكيلة والأسعار هنا. شغّل جافاسكربت لتجميع الطلب ونسخه.",
              "Browse products and prices here. Enable JavaScript to assemble and copy your order.",
            )}
          </p>
        </div>
      </noscript>
    </>
  )
}
export function Footer({ c }: View) {
  const t = local(c)
  const alt = c.store.edition.entrance !== "home"
  const pageLink = c.page.kind === "home" && alt ? "showroom" : currentPath(c.page)
  return (
    <footer class="footer">
      <div class="wrap">
        <div class="foot-top">
          <Wordmark c={c} />
          <nav aria-label={t("روابط إضافية", "More links")}>
            {alt && <a href={href(c, "showroom")}>{t("واجهة الدار", "The storefront")}</a>}
            {c.priceList && (
              <a href="/Nawla-prices.pdf" download="Ghabra-prices.pdf">
                {t("كتالوج الأسعار", "Price list")} PDF
              </a>
            )}
            <a href={href(c, "catalog")}>{t("كل المنتجات", "All products")}</a>
            <a href={href(c, "prints")}>{t("دليل النقشات", "Print room")}</a>
            <a href={href(c, "order")}>{t("طلب سريع", "Quick order")}</a>
            <a href={href(c, "guide")}>{t("دليل الشراء", "Buying guide")}</a>
            {!c.meeting && (
              <button class="chat-entry js" data-action="chat" aria-haspopup="dialog" aria-controls="chat">
                <Icon name="chat" size={20} />
                {t("تحدث معنا", "Chat with us")}
              </button>
            )}
          </nav>
          <a href={href(c, pageLink, c.language === "ar" ? "en" : "ar")} data-language>
            {t("English", "العربية")}
          </a>
        </div>
        <div class="foot-bottom">
          <span>
            {t(
              "معرض تجريبي. الصور والأسعار للتوضيح، والطلبات لا تُرسل.",
              "Sample shop. Images and prices are illustrative. No orders are sent.",
            )}
          </span>
          <a href={c.meeting ? "#studio" : href(c, "studio")} class="studio-link">
            <Icon name="grid" size={16} />
            {t("معرض التصاميم", "Design studio")}
          </a>
        </div>
      </div>
    </footer>
  )
}

export function DialogTitle({ c, id, children }: View & { id: string; children: ComponentChildren }) {
  const t = local(c)
  return (
    <div class="dialog-title">
      <h2 id={id}>{children}</h2>
      <ToolsButton icon="close" action="close" label={t("إغلاق", "Close")} />
    </div>
  )
}
export function Swatches({
  c,
  selected,
  campaign = false,
}: View & { selected?: string; campaign?: boolean }) {
  return (
    <div class="swatches">
      {c.store.prints.map((d) => (
        <a
          href={href(c, campaign ? "c/" + d.id : printPath(d))}
          class="swatch"
          aria-current={d.id === selected ? "page" : undefined}
        >
          <Photo c={c} name={d.id + "-swatch"} alt="" sizes="72px" cap={112} />
          <span>{d.name[c.language]}</span>
        </a>
      ))}
    </div>
  )
}

export function Prices({ c, product: p }: View & { product: Product }) {
  const lang = c.language,
    v = p.variants[0]
  return (
    <div class="prices">
      {modes.map((mode) => (
        <span class="price-line" data-at={mode}>
          <bdi>{money(v[mode], lang)}</bdi> <span>/ {cuts[p.cut].single[lang]}</span>
          {mode === "wholesale" && <span class="pack-space">{packText(p, lang)}</span>}
        </span>
      ))}
    </div>
  )
}
export function Love({ c, p, title }: View & { p: Product; title: string }) {
  const label = local(c)("حفظ في المفضّلة", "Save favourite") + " · " + title
  return (
    <button
      class="save icon-btn js"
      type="button"
      data-save={p.code}
      aria-pressed="false"
      aria-label={label}
      title={label}
    >
      <Icon name="heart" size={21} />
    </button>
  )
}
export function Tile({
  c,
  product: p,
  design: d,
  eager = false,
  compact = false,
}: View & {
  product: Product
  design: Design
  eager?: boolean
  compact?: boolean
}) {
  const lang = c.language
  const title = itemName(p, d, lang)
  const link = href(c, productPath(p))
  const quick = local(c)("إضافة سريعة", "Quick add") + " · " + title
  return (
    <article class="tile" data-item={p.code}>
      <div class="tile-photo">
        <a href={link} tabIndex={-1} aria-hidden="true">
          <Photo
            c={c}
            name={photoId(p)}
            alt=""
            priority={eager}
            deferPhoto={!eager}
            sizes="(max-width: 700px) 46vw, (max-width: 1050px) 31vw, (max-width: 1600px) 23vw, 360px"
            cap={compact ? 360 : 540}
          />
        </a>
        <Love c={c} p={p} title={title} />
        <button
          class="tile-add icon-btn js"
          type="button"
          data-quick={p.code}
          aria-label={quick}
          title={quick}
        >
          <Icon name="plus" />
        </button>
      </div>
      <div class="tile-name">
        <h3>
          <a href={link}>{title}</a>
        </h3>
        <bdi class="code">{p.code}</bdi>
      </div>
      <Prices c={c} product={p} />
    </article>
  )
}
export function Tiles({
  c,
  products,
  eager = false,
  compact = false,
}: View & {
  products: Product[]
  eager?: boolean
  compact?: boolean
}) {
  return (
    <div class="tiles">
      {products.map((p, i) => {
        const d = c.store.prints.find((d) => d.id === p.print)
        return d && <Tile c={c} product={p} design={d} eager={eager && i < 2} compact={compact} />
      })}
    </div>
  )
}
export function Stepper({ c }: View) {
  const t = local(c)
  return (
    <div class="stepper" dir="ltr">
      <ToolsButton icon="minus" action="minus" label={t("تقليل الكمية", "Decrease quantity")} />
      <input
        name="count"
        type="number"
        inputMode="numeric"
        min="1"
        step="1"
        max={maxCount}
        required
        value="1"
        aria-label={t("الكمية", "Quantity")}
      />
      <ToolsButton icon="plus" action="plus" label={t("زيادة الكمية", "Increase quantity")} />
    </div>
  )
}
export function BuyForm({ c, p, slim = false }: View & { p: Product; slim?: boolean }) {
  const t = local(c),
    lang = c.language,
    cut = cuts[p.cut]
  const v = p.variants[0]
  const mode = c.store.edition.mode
  const firstPrice = money(unitCount(p, mode, 1) * v[mode], lang)
  return (
    <form data-buy={p.code} class={slim ? "buy-slim js" : "buy-form js"}>
      {!slim && (
        <>
          <div class="rate-choice">
            {modes.map((m) => (
              <button type="button" data-mode={m} aria-pressed={m === c.store.edition.mode}>
                <span>{modeName[m][lang]}</span>
                <b data-rate={m}>{money(v[m], lang)}</b>
                <small>
                  {t("لكل ", "per ")}
                  {cut.single[lang]}
                </small>
              </button>
            ))}
          </div>
          <fieldset class="size-options">
            <legend>{cut.option[lang]}</legend>
            {p.variants.map((v, i) => (
              <label>
                <input type="radio" name="size" value={v.size} checked={i === 0} />
                <span>
                  <bdi dir={lang === "ar" ? "rtl" : "ltr"}>{sizeText(p.cut, v.size, lang)}</bdi>
                </span>
              </label>
            ))}
          </fieldset>
        </>
      )}
      {slim && (
        <label class="slim-select">
          <span class="sr">{cut.option[lang]}</span>
          <select name="size">
            {p.variants.map((v) => (
              <option value={v.size}>{sizeText(p.cut, v.size, lang)}</option>
            ))}
          </select>
        </label>
      )}
      <div class="buy-unit">
        <span data-unit>{rateLabel(p, v, mode, lang)}</span>
        <strong data-unit-price>{firstPrice}</strong>
      </div>
      <div class="amount">
        <Stepper c={c} />
        <span data-quantity>{slim ? firstPrice : quantityLabel(p, mode, 1, lang)}</span>
      </div>
      <button class="primary add-submit" type="submit">
        <Icon name="plus" size={19} />
        <span>{slim ? t("إضافة", "Add") : t("أضف للطلب", "Add to order")}</span>
        {!slim && <bdi data-cost>{firstPrice}</bdi>}
      </button>
      <small role="alert" data-buy-error hidden />
    </form>
  )
}
