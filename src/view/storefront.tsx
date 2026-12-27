import { inks } from "../edition"
import { local, href, type Context } from "../routes"
import { Header, Footer, DialogTitle, Photo, Stepper, Switch, ToolsButton, type View } from "./shop"
import { Blossom, Icon } from "./icons"
import { Detail, Gallery, Guide, Home, PrintRoom, Trade } from "./pages"

function FindDialog({ c }: View) {
  const t = local(c)
  return (
    <dialog id="search" class="drawer" aria-labelledby="search-title">
      <DialogTitle c={c} id="search-title">
        {t("عن شو عم تدوّر؟", "Find a product")}
      </DialogTitle>
      <label class="find">
        <Icon name="search" />
        <input
          type="search"
          data-site-search
          autofocus
          aria-label={t("البحث", "Search")}
          placeholder={t("جرّب ياسمين أو F-01", "Try jasmine or F-01")}
        />
      </label>
      <div data-search-status role="status" />
      <div data-search-results />
      <a class="text-link" href={href(c, "catalog")}>
        {t("كل المنتجات", "See all products")} <Icon name="arrow" />
      </a>
    </dialog>
  )
}

function QuickDialog({ c }: View) {
  const t = local(c)
  return (
    <dialog id="quick" class="drawer" aria-labelledby="quick-title">
      <DialogTitle c={c} id="quick-title">
        {t("إضافة سريعة", "Quick add")}
      </DialogTitle>
      <a data-quick-link class="quick-link">
        <img width={98} height={120} alt="" data-quick-img />
        <div>
          <bdi class="code" data-quick-code></bdi>
          <h3 data-quick-name />
          <span class="text-link">
            {t("تفاصيل المنتج", "Product details")}
            <Icon name="arrow" size={18} />
          </span>
        </div>
      </a>
      <Switch c={c} />
      <form class="buy-form" data-buy="">
        <label class="quick-size">
          <span data-quick-dimension />
          <select name="size" />
        </label>
        <div class="buy-unit">
          <span data-unit />
          <strong data-unit-price />
        </div>
        <div class="amount">
          <Stepper c={c} />
          <span data-quantity />
        </div>
        <button class="primary add-submit" type="submit">
          <Icon name="plus" size={19} />
          {t("أضف للطلب", "Add to order")} <bdi data-cost />
        </button>
        <small role="alert" data-buy-error hidden />
      </form>
    </dialog>
  )
}

function Bag({ c }: View) {
  const t = local(c)
  return (
    <>
      <dialog id="bag" class="drawer" aria-labelledby="bag-title">
        <DialogTitle c={c} id="bag-title">
          {t("قائمة الطلب", "Order list")}
        </DialogTitle>
        <div class="empty" data-blank>
          <Icon name="bag" size={42} />
          <h3>{t("ما أضفت شي بعد", "Your list is empty")}</h3>
          <p>{t("اختر نقشة وأضف الكمية التي تحتاجها.", "Pick a print and add the quantity you need.")}</p>
          <a class="primary" href={href(c, "catalog")}>
            {t("تصفّح التشكيلة", "Explore the collection")}
          </a>
          <a data-track-whatsapp hidden class="quiet" target="_blank" rel="noopener noreferrer">
            {t("تابع طلبك عبر واتساب", "Track on WhatsApp")}
          </a>
          <button type="button" class="quiet" data-copy-tracking hidden>
            {t("نسخ رمز تتبّع آخر طلب", "Copy last order tracking code")}
          </button>
        </div>
        <div data-filled>
          <div data-bag-rows />
          <form class="notes" data-contact id={c.meeting ? undefined : "checkout"}>
            {!c.meeting && (
              <>
                <label>
                  {t("الاسم", "Name")}
                  <input name="customer" required maxlength={80} autocomplete="name" dir="auto" />
                </label>
                <label>
                  {t("رقم الهاتف", "Phone number")}
                  <input name="phone" type="tel" required maxlength={25} autocomplete="tel" dir="ltr" />
                </label>
              </>
            )}
            <label>
              {t("مدينة التوصيل", "Delivery city")} <small>{t("اختياري", "Optional")}</small>
              <input
                name="city"
                dir="auto"
                maxlength={60}
                autocomplete="off"
                placeholder={t("مثلاً حلب", "For example, Aleppo")}
              />
            </label>
            <details>
              <summary>{t("أضف ملاحظة للبائع", "Add a note for the seller")}</summary>
              <textarea
                name="note"
                dir="auto"
                maxlength={360}
                rows={3}
                autocomplete="off"
                aria-label={t("ملاحظة", "Note")}
              />
            </details>
          </form>
          <div class="bag-foot">
            <div class="sum">
              <span>{t("المجموع قبل الشحن", "Total before delivery")}</span>
              <bdi data-total />
            </div>
            {!c.meeting && (
              <>
                <button type="submit" form="checkout" class="primary">
                  {t("إرسال الطلب", "Place order")}
                </button>
                <p role="alert" data-order-error hidden />
              </>
            )}
            <button type="button" class={c.meeting ? "primary whatsapp" : "quiet"} data-action="preview">
              <Icon name="send" />
              {t("معاينة رسالة واتساب", "Preview WhatsApp message")}
            </button>
            <button type="button" class="quiet" data-action="close">
              {t("أكمل التسوّق", "Continue shopping")}
            </button>
          </div>
        </div>
      </dialog>
      <template id="row">
        <article class="order-row">
          <a data-line-link>
            <img width={80} height={100} alt="" />
          </a>
          <div class="order-data">
            <div class="row-title">
              <h3 data-line-title />
              <ToolsButton icon="trash" action="remove" label={t("حذف", "Remove")} />
            </div>
            <div data-line-spec>
              <bdi class="code" data-line-code />
              {" · "}
              <span data-line-size />
              {" · "}
              <span data-line-mode />
            </div>
            <div data-line-math />
            <div class="row-end">
              <Stepper c={c} />
              <bdi data-line-total />
            </div>
          </div>
        </article>
      </template>
      <dialog id="review" class="drawer" aria-labelledby="review-title">
        <DialogTitle c={c} id="review-title">
          {t("رسالة واتساب", "WhatsApp draft")}
        </DialogTitle>
        <p class="review-hint">
          {t(
            "نسخة للعرض فقط. انسخ الرسالة كما هي أو عدّلها هنا. لن تُرسل لأي رقم.",
            "Preview only. Copy the message or edit it first. No recipient is connected.",
          )}
        </p>
        <textarea
          class="message"
          rows={10}
          data-draft
          dir="auto"
          aria-label={t("نص الطلب", "Order message")}
        />
        <button type="button" class="primary whatsapp" data-action="copy-draft">
          <Icon name="copy" size={19} />
          {t("نسخ الرسالة", "Copy message")}
        </button>
        <button type="button" class="quiet" data-action="bag">
          <Icon name="back" size={18} />
          {t("عدّل الطلب", "Edit order")}
        </button>
        <details class="fold example-reply">
          <summary>
            {t("كيف يتابع البائع؟", "How could the seller follow up?")}
            <Icon name="plus" />
          </summary>
          <p>
            {t("مثال لردّ يدوي بعد وصول الطلب.", "An example of a manual reply after receiving the request.")}
          </p>
          <div data-answer />
          <button type="button" class="text-link" data-action="copy-reply">
            <Icon name="copy" size={17} />
            {t("نسخ الردّ", "Copy reply")}
          </button>
        </details>
      </dialog>
    </>
  )
}

function Chat({ c }: View) {
  const t = local(c)
  const shortcuts = [
    [
      "compare",
      t("مقارنة منتجين", "Compare two products"),
      t(
        "شو القطعتين اللي حابب تقارن بينهن؟ وصفلي النقشة أو اللون.",
        "Which two products? Describe their patterns or colors.",
      ),
    ],
    [
      "bag",
      t("إضافة منتج للطلب", "Add to my order"),
      t("شو حابب تضيف؟ وصفلي القطعة والقياس والكمية.", "Tell me the pattern, size and quantity."),
    ],
    [
      "parcel",
      t("تتبّع طلبي", "Track my order"),
      t(
        "ما لقيت طلب محفوظ هون. افتح المحادثة من الجهاز اللي طلبت منه.",
        "No saved order here. Open chat on the device you ordered from.",
      ),
    ],
  ] as const
  return (
    <dialog id="chat" aria-labelledby="chat-title">
      <header class="chat-head">
        <Blossom size={29} />
        <h2 id="chat-title">{t("مساعد التسوّق", "Shopping assistant")}</h2>
        <ToolsButton icon="close" action="close" label={t("إغلاق", "Close")} />
      </header>
      <div class="chat-welcome">
        <div class="chat-prints">
          {c.store.prints.slice(0, 3).map((d) => (
            <Photo c={c} name={d.id + "-swatch"} alt="" sizes="62px" cap={112} />
          ))}
        </div>
        <h3>{t("أهلاً! كيف فيني ساعدك؟", "How can I help?")}</h3>
        <p>{t("اسألني عن الأقمشة والنقشات والأسعار.", "Ask me about fabrics, prints and prices.")}</p>
        {shortcuts.map(([icon, label, prompt]) => (
          <button type="button" disabled data-prompt={prompt} data-track={icon === "parcel" ? "" : undefined}>
            <Icon name={icon} size={20} />
            {label}
            <Icon name="arrow" size={17} />
          </button>
        ))}
      </div>
      <div role="log" aria-label={t("المحادثة", "Conversation")} data-chat-log="" hidden />
      <template id="chat-item">
        <div class="chat-item">
          <img alt="" width={54} height={66} />
          <div>
            <strong />
            <small>
              <bdi data-code /> · <span />
            </small>
            <bdi data-subtotal />
          </div>
          <button class="primary" type="button">
            {t("أضف للطلب", "Add to order")}
          </button>
        </div>
      </template>
      <form data-chat="">
        <small role="status" data-chat-status="" hidden />
        <div class="chat-compose">
          <input
            required
            readOnly
            maxLength={600}
            autocomplete="off"
            enterKeyHint="send"
            aria-label={t("رسالتك", "Your message")}
            aria-describedby="chat-privacy"
            placeholder={t("اكتب رسالتك…", "Type your message…")}
          />
          <button type="submit" class="icon-btn" aria-label={t("إرسال", "Send")}>
            <Icon name="up" />
          </button>
        </div>
        <small id="chat-privacy">
          {t(
            "نحفظ المحادثات لمراجعة الفريق ونستخدم OpenAI. تجنّب البيانات الشخصية.",
            "Chats are saved for staff review. AI uses OpenAI. Avoid personal details.",
          )}
        </small>
      </form>
    </dialog>
  )
}

function Content({ c }: View) {
  const p = c.page,
    t = local(c)
  switch (p.kind) {
    case "home":
      return <Home c={c} />
    case "catalog":
    case "saved":
      return <Gallery c={c} />
    case "print":
      return <PrintRoom c={c} design={p.design} />
    case "order":
      return <Trade c={c} />
    case "product":
      return <Detail c={c} p={p.product} d={p.design} />
    case "campaign":
      return <Detail c={c} p={p.design.items[0]} d={p.design} campaign />
    case "guide":
      return <Guide c={c} />
    case "missing":
      return (
        <div class="empty">
          <h1>{t("هذه الصفحة غير موجودة", "This page could not be found")}</h1>
          <a class="primary" href={href(c, "")}>
            {t("العودة للمتجر", "Back to the shop")}
          </a>
        </div>
      )
  }
}
export function Storefront({ c }: { c: Context }) {
  const t = local(c)
  const { ink, mode } = c.store.edition
  return (
    <div
      id="shop"
      lang={c.language}
      dir={c.language === "ar" ? "rtl" : "ltr"}
      data-ink={ink}
      data-tier={mode}
      data-page={c.page.kind}
      data-campaign={c.page.kind === "campaign" ? c.page.design.id : undefined}
      style={{ "--ink": inks[ink].color, "--tint": inks[ink].paper }}
    >
      <Header c={c} />
      <main id="content" tabIndex={-1}>
        <Content c={c} />
      </main>
      {!c.meeting && <Chat c={c} />}
      <Footer c={c} />
      <FindDialog c={c} />
      <QuickDialog c={c} />
      <Bag c={c} />
      <div id="notice" role="status" aria-live="polite" hidden>
        <Icon name="check" size={18} />
        <span></span>
        <button type="button" data-action="bag">
          {t("راجع الطلب", "Review order")}
        </button>
      </div>
    </div>
  )
}
