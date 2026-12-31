import {
  cuts,
  cutOrder,
  itemName,
  modeName,
  money,
  packText,
  photoId,
  sizeText,
  type Design,
  type Product,
} from "../catalog"
import { href, local, printPath, productPath, sections, titleFor } from "../routes"
import { Icon, Blossom } from "./icons"
import { BuyForm, Love, Photo, Swatches, Switch, Tile, Tiles, ToolsButton, type View } from "./shop"

function Story({ c }: View) {
  const t = local(c)
  return (
    <section class="story">
      <Photo
        c={c}
        name="courtyard"
        sizes="100vw"
        cap={1040}
        deferPhoto
        alt={t(
          "بيجاما مطويّة ووسائد بنقشة الياسمين الأزرق على مقعد خشبي",
          "Folded blue jasmine pyjamas and matching cushions on a wooden bench",
        )}
      />
      <div>
        <h2>{t("الياسمين من القماش للبيت", "Jasmine, beyond the roll")}</h2>
        <p>
          {t(
            "شاهد النقشة على القماش، وعلى طقم السرير وملابس البيت.",
            "See the print on cotton by the metre, sheets and homewear.",
          )}
        </p>
        <a class="text-link" href={href(c, "prints/jasmine")}>
          {t("شاهد المجموعة", "Explore the print")} <Icon name="arrow" />
        </a>
      </div>
    </section>
  )
}

export function Home({ c }: View) {
  const t = local(c)
  const { store, language: l } = c
  const lead = store.lead
  const chosen = [lead.items[0], ...lead.items.slice(1).filter((p) => p.cut !== "set")]
  for (const print of store.prints.slice(1)) {
    const next = print.items.find((p) => p.cut === "table") ?? print.items[0]
    if (chosen.length < 4) chosen.push(next)
  }
  return (
    <>
      <section class="hero">
        <Photo
          c={c}
          name="bolts"
          mobile="bolts-phone"
          sizes="100vw"
          priority
          alt={t(
            "لفّات قماش بنقشات الياسمين والرمان وخط الزيتون",
            "Rolls of blue jasmine, pomegranate and olive stripe cotton",
          )}
        />
        <div class="wrap hero-inner">
          <div class="hero-copy">
            <h1>{t("نقشات من الشام", "Prints of Damascus")}</h1>
            <p>
              {t(
                "أقمشة بالمتر واللفّة، وشراشف ومفارش بالنقشة نفسها.",
                "Cotton by the metre or roll, with matching bed and table linen.",
              )}
            </p>
            <a class="hero-cta" href={href(c, "fabric")}>
              {t("تسوّق الأقمشة", "Shop fabric")} <Icon name="arrow" size={20} />
            </a>
          </div>
        </div>
        {store.prints
          .filter((d) => ["jasmine", "pomegranate", "olive"].includes(d.id))
          .map((d) => (
            <a
              class={"pin pin-" + d.id}
              href={href(c, productPath(d.items[0]))}
              aria-label={itemName(d.items[0], d, l)}
            >
              <Icon name="plus" size={17} />
              <span>{d.name[l]}</span>
            </a>
          ))}
      </section>
      <section class="fabric-bar wrap">
        <div class="swatch-heading">
          <h2>{t("تسوّق حسب النقشة", "Shop by print")}</h2>
          <a class="text-link" href={href(c, "prints")}>
            {t("دليل النقشات", "Print room")} <Icon name="arrow" size={18} />
          </a>
        </div>
        <Swatches c={c} />
      </section>
      <section class="wrap edit">
        <div class="section-head">
          <h2>
            {t("مختارات ", "Selected by ")}
            {store.edition.brand[l]}
          </h2>
          <a class="text-link" href={href(c, "catalog")}>
            {t("كل المنتجات", "See all")} <Icon name="arrow" size={18} />
          </a>
        </div>
        <Tiles c={c} products={chosen} compact />
      </section>
      {store.edition.homewear && store.prints.some((d) => d.id === "jasmine") && <Story c={c} />}
      <div class="wrap trade-link">
        <Blossom size={58} />
        <div>
          <h2>{t("تجهّز طلبية للمحل؟", "Restocking your shop?")}</h2>
          <p>
            {t(
              "اجمع اللفّات والربطات من قائمة واحدة، وراجع الكميات قبل طلب السعر.",
              "Pick rolls and packs in one list. Check the quantities before requesting a quote.",
            )}
          </p>
        </div>
        <a class="primary" href={href(c, "order")}>
          {t("افتح الطلب السريع", "Start a quick order")} <Icon name="arrow" size={19} />
        </a>
      </div>
    </>
  )
}

export function SectionNav({ c, current }: View & { current: string }) {
  const t = local(c)
  return (
    <div class="section-nav">
      <nav aria-label={t("الأقسام", "Categories")}>
        <a href={href(c, "catalog")} aria-current={current === "all" ? "page" : undefined}>
          {t("الكل", "All")}
        </a>
        {cutOrder
          .filter((cut) => c.store.products.some((p) => p.cut === cut))
          .map((cut) => (
            <a aria-current={cut === current ? "page" : undefined} href={href(c, sections[cut])}>
              {cuts[cut].nav[c.language]}
            </a>
          ))}
      </nav>
      <a class="counter-link" href={href(c, "order")}>
        <Icon name="list" size={19} />
        {t("طلب سريع", "Quick order")}
      </a>
    </div>
  )
}
function Filters({ c, trade = false }: View & { trade?: boolean }) {
  const t = local(c)
  return (
    <div class="filters js">
      <label class="find">
        <Icon name="search" size={19} />
        <input
          type="search"
          data-find
          aria-label={t("بحث في المنتجات", "Search products")}
          placeholder={t("اسم، نقشة أو رمز…", "Name, print or code…")}
        />
      </label>
      {trade && (
        <select data-cut aria-label={t("القسم", "Category")}>
          <option value="">{t("كل الأقسام", "All categories")}</option>
          {cutOrder
            .filter((cut) => c.store.products.some((p) => p.cut === cut))
            .map((cut) => (
              <option value={cut}>{cuts[cut].nav[c.language]}</option>
            ))}
        </select>
      )}
      <select data-pattern aria-label={t("النقشة", "Print")}>
        <option value="">{t("كل النقشات", "All prints")}</option>
        {c.store.prints.map((d) => (
          <option value={d.id}>{d.name[c.language]}</option>
        ))}
      </select>
      <select data-sort aria-label={t("الترتيب", "Sort products")}>
        <option value="default">{t("الترتيب المقترح", "Recommended")}</option>
        <option value="low">{t("الأقل سعراً", "Lowest unit price")}</option>
        <option value="high">{t("الأعلى سعراً", "Highest unit price")}</option>
        <option value="code">{t("رمز المنتج", "Product code")}</option>
      </select>
      <span role="status" data-results>
        {t("النتائج ", "Results ")}
        {
          c.store.products.filter(
            (p) => c.page.kind !== "catalog" || c.page.filter === "all" || p.cut === c.page.filter,
          ).length
        }
      </span>
    </div>
  )
}
function Nothing({ c, saved = false }: View & { saved?: boolean }) {
  const t = local(c)
  return (
    <div class="empty" data-no-results hidden>
      <Icon name={saved ? "heart" : "search"} size={34} />
      <h2>
        {saved
          ? t("ما في قطع محفوظة بعد", "No favourites yet")
          : t("ما لقينا منتجات مطابقة", "No matching products")}
      </h2>
      <p>
        {saved
          ? t(
              "اضغط على القلب على صورة أي منتج ليرجع معك لهون.",
              "Choose the heart on a product to keep it here.",
            )
          : t("جرّب اسم النقشة أو رمزاً مثل F-01.", "Try the name of a print or a code like F-01.")}
      </p>
      {saved ? (
        <a class="primary" href={href(c, "catalog")}>
          {t("تصفّح التشكيلة", "Explore the collection")}
        </a>
      ) : (
        <button type="button" class="outline" data-action="reset-filters">
          {t("مسح الفلاتر", "Clear filters")}
        </button>
      )}
    </div>
  )
}
export function Gallery({ c }: View) {
  const t = local(c),
    page = c.page
  const saved = page.kind === "saved"
  const filter = page.kind === "catalog" ? page.filter : "all"
  const products = c.store.products.filter((p) => filter === "all" || p.cut === filter)
  return (
    <div class={"wrap gallery" + (saved ? " favourites" : "")} data-browser={saved ? "saved" : "catalog"}>
      <div class="section-head">
        <h1>{titleFor(c)}</h1>
        <Switch c={c} />
      </div>
      {!saved && (
        <>
          <SectionNav c={c} current={filter} />
          <Filters c={c} />
        </>
      )}
      {saved && <p>{t("محفوظة في هذا المتصفح.", "Saved in this browser.")}</p>}
      <Tiles c={c} products={products} eager={!saved} />
      <Nothing c={c} saved={saved} />
    </div>
  )
}

export function PrintRoom({ c, design: d }: View & { design: Design }) {
  const t = local(c),
    lang = c.language
  const special = d.items.find((p) => p.cut === "bed") ?? d.items[1] ?? d.items[0]
  return (
    <div class={"print-room theme-" + d.id}>
      <div class="print-head wrap">
        <h1>{t("دليل النقشات", "The print room")}</h1>
        <Swatches c={c} selected={d.id} />
      </div>
      <section class="print-spread">
        <div class="print-layout wrap">
          <div class="print-caption">
            <div class="sample-no">
              <Blossom size={28} />
              <bdi>
                {t("نقشة ", "Print ")}
                {d.number}
              </bdi>
            </div>
            <h2 class={d.name[lang].length > 18 ? "small-title" : undefined}>{d.name[lang]}</h2>
            <p>{d.description[lang]}</p>
            <a class="primary" href={href(c, productPath(d.items[0]))}>
              {t("اختر عرض القماش", "Choose fabric width")} <Icon name="arrow" size={18} />
            </a>
          </div>
          <a class="print-large" href={href(c, productPath(special))}>
            <Photo
              c={c}
              name={photoId(special)}
              alt={itemName(special, d, lang)}
              sizes="(max-width: 700px) 71vw, 39vw"
              priority
              cap={760}
            />
            <span>
              {cuts[special.cut].nav[lang]} <Icon name="arrow" size={17} />
            </span>
          </a>
          <a class="print-detail" href={href(c, productPath(d.items[0]))}>
            <Photo
              c={c}
              name={d.items.length === 1 ? d.id + "-swatch" : photoId(d.items[0])}
              alt={itemName(d.items[0], d, lang)}
              sizes="(max-width: 700px) 33vw, 22vw"
              cap={540}
            />
            <span>
              {d.items.length === 1 ? t("التفاصيل", "Detail") : t("القماش", "Fabric")}{" "}
              <Icon name="arrow" size={17} />
            </span>
          </a>
        </div>
      </section>
      <section class="wrap edit">
        <div class="section-head">
          <h2>{t("بنفس النقشة", "In this print")}</h2>
          <Switch c={c} />
        </div>
        <div class="tiles">
          {d.items.map((p) => (
            <Tile c={c} product={p} design={d} />
          ))}
        </div>
      </section>
    </div>
  )
}

export function Trade({ c }: View) {
  const t = local(c),
    lang = c.language
  return (
    <div class="counter" data-browser="order">
      <div class="counter-hero">
        <div class="wrap">
          <div class="print-only">
            <strong>{c.store.edition.brand[lang]}</strong>
            <span data-at="wholesale">
              {t(
                "الجملة · سعر الوحدة ثم سعر اللفّة أو الربطة",
                "Wholesale · Unit and full roll or pack prices",
              )}
            </span>
            <span data-at="retail">{t("المفرّق · سعر الوحدة", "Retail · Unit prices")}</span>
            <small>{t("أسعار تجريبية بالليرة السورية قبل الشحن", "Sample SYP prices before delivery")}</small>
          </div>
          <div class="counter-title">
            <div class="counter-info">
              <h1>{t("طلب سريع", "Quick order")}</h1>
              <div class="counter-tools">
                <Switch c={c} />
                <p data-at="wholesale">
                  {t("الجملة باللفّة أو الربطة، من قياس واحد.", "Whole rolls or packs, one size per line.")}
                </p>
                <p data-at="retail">
                  {t("اختر عدد الأمتار أو القطع لكل قياس.", "Whole metres or items, one size per line.")}
                </p>
              </div>
            </div>
            <div class="price-actions">
              {c.priceList && (
                <a class="outline" href="/Nawla-prices.pdf" download="Ghabra-prices.pdf">
                  <Icon name="download" size={18} />
                  {t("الكتالوج", "Catalog")} PDF
                </a>
              )}
              <button type="button" class="outline js" data-action="print">
                <Icon name="print" size={19} />
                {t("طباعة الأسعار", "Print prices")}
              </button>
            </div>
          </div>
        </div>
      </div>
      <div class="wrap">
        <Filters c={c} trade />
        <div class="counter-columns" aria-hidden="true">
          <span>{t("المنتج", "Product")}</span>
          <span>{t("القياس", "Size")}</span>
          <span>{t("السعر", "Price")}</span>
          <span>{t("الكمية", "Quantity")}</span>
          <span>{t("الطلب", "Order")}</span>
        </div>
        <div class="trade-list">
          {cutOrder
            .flatMap((cut) => c.store.products.filter((p) => p.cut === cut))
            .map((p, index) => {
              const design = c.store.prints.find((d) => d.id === p.print)
              if (!design) return null
              return (
                <article class="trade-row" data-item={p.code}>
                  <a class="trade-desc" href={href(c, productPath(p))}>
                    <img
                      src={c.images.thumbs[photoId(p)]}
                      width="70"
                      height="82"
                      loading={index < 2 ? "eager" : "lazy"}
                      alt=""
                    />
                    <div>
                      <bdi class="code">{p.code}</bdi>
                      <h2>{itemName(p, design, lang)}</h2>
                      <span data-added={p.code} hidden />
                    </div>
                  </a>
                  <BuyForm c={c} p={p} slim />
                  <div class="print-only">
                    {p.variants.map((v) => (
                      <div class="printed-rate">
                        <bdi dir={lang === "ar" ? "rtl" : "ltr"}>{sizeText(p.cut, v.size, lang)}</bdi>
                        <span data-at="wholesale">
                          {money(v.wholesale, lang)} / {cuts[p.cut].single[lang]} · {packText(p, lang)} ·{" "}
                          {money(v.wholesale * p.pack, lang)}
                        </span>
                        <span data-at="retail">
                          {money(v.retail, lang)} / {cuts[p.cut].single[lang]}
                        </span>
                      </div>
                    ))}
                  </div>
                  <noscript>
                    <a href={href(c, productPath(p))}>{t("عرض الأسعار", "View prices")}</a>
                  </noscript>
                </article>
              )
            })}
        </div>
        <Nothing c={c} />
        <div class="counter-bottom js">
          <span data-summary>{t("لم تُضف أي منتج بعد", "No products added yet")}</span>
          <button type="button" class="primary" data-action="bag">
            <Icon name="bag" size={19} />
            {t("راجع الطلب", "Review order")}
          </button>
        </div>
      </div>
    </div>
  )
}

export function Detail({ c, p, d, campaign = false }: View & { p: Product; d: Design; campaign?: boolean }) {
  const t = local(c),
    lang = c.language,
    cut = cuts[p.cut]
  const title = itemName(p, d, lang)
  const same = c.store.prints.flatMap((pd) => pd.items.filter((q) => q.cut === p.cut).map((q) => ({ q, pd })))
  return (
    <div class={campaign ? "campaign theme-" + d.id : "product"}>
      <div class="wrap">
        <nav class="crumbs" aria-label={t("مسار التصفّح", "Breadcrumb")}>
          <a href={href(c, sections[p.cut])}>
            <Icon name="back" size={18} /> {cut.nav[lang]}
          </a>
          <span>/</span>
          <a href={href(c, printPath(d))}>{d.name[lang]}</a>
        </nav>
        <div class="detail">
          <div class="photo-col" data-kind={p.cut}>
            <button
              type="button"
              class="open-photo"
              data-action="zoom"
              aria-label={t("تكبير الصورة", "Enlarge photograph")}
            >
              <Photo
                c={c}
                name={photoId(p)}
                alt={title}
                priority
                cap={760}
                sizes="(max-width: 700px) 90vw, (max-width: 1400px) 46vw, 640px"
              />
              <span class="icon-btn js">
                <Icon name="expand" size={20} />
              </span>
            </button>
            <Love c={c} p={p} title={title} />
            {campaign && (
              <button class="campaign-jump js" type="button" data-action="choose">
                <Icon name="send" size={19} />
                {t("جهّز طلب واتساب", "Build a WhatsApp inquiry")}
                <Icon name="down" size={16} />
              </button>
            )}
          </div>
          <div class="details">
            <div class="item-info">
              {campaign && (
                <a class="campaign-label" href={href(c, printPath(d))}>
                  <Blossom size={21} />
                  {t("من مجموعة ", "From the collection · ")}
                  {d.name[lang]}
                </a>
              )}
              <div class="product-title">
                <h1>{title}</h1>
                <bdi class="code">{p.code}</bdi>
              </div>
              <p>{d.description[lang]}</p>
            </div>
            {!campaign && (
              <div class="variants">
                {same.map(({ q, pd }) => (
                  <a
                    href={href(c, productPath(q))}
                    aria-label={pd.name[lang]}
                    aria-current={q.code === p.code ? "page" : undefined}
                    title={pd.name[lang]}
                  >
                    <Photo c={c} name={pd.id + "-swatch"} sizes="44px" alt="" cap={112} />
                  </a>
                ))}
              </div>
            )}
            <BuyForm c={c} p={p} />
            <div class="under-buy">
              <span>
                <Icon name="send" size={18} />
                {t("راجع رسالة واتساب قبل نسخها", "Preview your WhatsApp message before copying")}
              </span>
              <button type="button" class="share js" data-action="copy-link">
                <Icon name="share" size={17} />
                {t("نسخ الرابط", "Copy link")}
              </button>
            </div>
            <details class="fold" open={campaign}>
              <summary>
                {t("تفاصيل المنتج", "Product details")}
                <Icon name="plus" size={18} />
              </summary>
              <p>{cut.detail[lang]}</p>
            </details>
            <details class="fold">
              <summary>
                {t("جدول الأسعار والقياسات", "Price and size guide")}
                <Icon name="plus" size={18} />
              </summary>
              <table>
                <thead>
                  <tr>
                    <th>{cut.option[lang]}</th>
                    <th>
                      {modeName.retail[lang]} / {cut.single[lang]}
                    </th>
                    <th>
                      {modeName.wholesale[lang]} / {cut.single[lang]}
                    </th>
                    <th>{packText(p, lang)}</th>
                  </tr>
                </thead>
                <tbody>
                  {p.variants.map((v) => (
                    <tr>
                      <td>
                        <bdi dir={lang === "ar" ? "rtl" : "ltr"}>{sizeText(p.cut, v.size, lang)}</bdi>
                      </td>
                      <td>{v.retail}</td>
                      <td>{v.wholesale}</td>
                      <td>{v.wholesale * p.pack}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>{t("أسعار توضيحية بالليرة السورية قبل الشحن.", "Sample prices in SYP before delivery.")}</p>
            </details>
          </div>
        </div>
        <section class="edit">
          <div class="section-head">
            <h2>
              {d.items.length > 1 ? t("بنفس النقشة", "In the same print") : t("نقشات أخرى", "More prints")}
            </h2>
            <a href={href(c, printPath(d))} class="text-link">
              {t("دليل النقشات", "Print room")} <Icon name="arrow" size={18} />
            </a>
          </div>
          <Tiles
            c={c}
            products={
              d.items.length > 1
                ? d.items.filter((item) => item.code !== p.code)
                : c.store.prints
                    .filter((dp) => dp.id !== d.id)
                    .slice(0, 4)
                    .map((dp) => dp.items[0])
            }
          />
        </section>
      </div>
      <dialog id="zoom" aria-label={title}>
        <ToolsButton icon="close" action="close" label={t("إغلاق", "Close")} />
        <div data-full-photo></div>
      </dialog>
    </div>
  )
}
export function Guide({ c }: View) {
  const t = local(c)
  const rows = [
    [
      t("كيف أختار بين الجملة والمفرّق؟", "Should I choose wholesale or retail?"),
      t(
        "للقماش بالمتر أو لقطعة واحدة اختر مفرّق. للّفّات والربطات الكاملة اختر جملة. بدّل بينهما في أعلى الصفحة، وتحتفظ كل إضافة بنوع الشراء الذي اخترته لها.",
        "Choose retail for whole metres or individual pieces. Choose wholesale for full rolls and packs. Switching at the top leaves earlier items in their original mode.",
      ),
    ],
    [
      t("كيف أعرف سعر اللفّة؟", "What does a roll cost?"),
      t(
        "حدّد عرض القماش لترى سعر المتر وطول اللفّة وثمنها. عند زيادة العدد يظهر مجموع الأمتار وثمن الطلب. لكل نقشة طول لفّة محدّد.",
        "Select the width to see the metre rate, roll length and full roll cost. Change the quantity for total metres and price. Length varies by print.",
      ),
    ],
    [
      t("هل يمكن جمع أكثر من قياس؟", "Can I mix sizes?"),
      t(
        "أضف كل قياس وحده. كل ربطة تضم قياساً واحداً. لطلب أصناف كثيرة استخدم صفحة الطلب السريع.",
        "Add each size separately. A pack contains one size. Use Quick order to pick several products at once.",
      ),
    ],
    [
      t("هل تمّ إرسال طلبي؟", "Has my order been sent?"),
      t(
        "هذه نسخة عرض بعلامة تجارية وصور وأسعار افتراضية. تستطيع نسخ طلبك ومراجعته فقط. لا يوجد رقم مستلم، ولن يتم حجز بضاعة أو تحصيل أي مبلغ.",
        "This concept store uses an invented brand, images and prices. You can review and copy the draft. There is no recipient, reservation, payment or automatic message.",
      ),
    ],
    [
      t("كيف يُحسب الشحن؟", "How is shipping calculated?"),
      t(
        "الأسعار المعروضة لا تشمل الشحن. يمكنك كتابة المدينة ليعرف البائع وجهة الشحن عند طلب السعر، ويبقى موعد التسليم والتوفّر للتأكيد.",
        "Shipping is excluded. You can add a destination city to the draft for the seller to quote. Availability and timing require confirmation.",
      ),
    ],
    [
      t("أين تُحفظ بياناتي؟", "Where are my selections kept?"),
      t(
        "يحفظ المتصفّح الأصناف والمفضّلة ونوع التسوّق على هذا الجهاز. تبقى المدينة والملاحظات في الصفحة المفتوحة فقط. لا نرسلها لأي جهة. احذف الاختيارات من القائمة أو امسح بيانات الموقع في المتصفّح.",
        "Your browser keeps your list, favourites and shopping mode on this device. City and notes stay in the open page only. Remove selections in the shop or clear site data in your browser.",
      ),
    ],
  ]
  return (
    <div class="wrap guide">
      <h1>{titleFor(c)}</h1>
      {rows.map(([q, a], i) => (
        <details class="fold" open={i === 0}>
          <summary>
            {q}
            <Icon name="plus" />
          </summary>
          <p>{a}</p>
        </details>
      ))}
      <a href={href(c, "order")} class="primary">
        {t("طلب سريع", "Quick order")}
        <Icon name="arrow" />
      </a>
    </div>
  )
}
