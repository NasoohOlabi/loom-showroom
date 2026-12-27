import { useLayoutEffect, useRef } from "preact/hooks"
import { renderToString } from "preact-render-to-string"
import { get } from "../client/helpers"
import { openShop } from "../client/shop"
import { routes, titleFor, type Context } from "../routes"
import { Storefront } from "../view/storefront"
import type { Payload, ViewModel } from "./data"

export type Device = "phone" | "wide" | "full"
type Props = {
  vm: ViewModel
  path: string
  styles: Payload["styles"]
  device: Device
  navigate: (path: string) => void
}

export function ShopPreview({ vm, path, styles, device, navigate }: Props) {
  const frame = useRef<HTMLIFrameElement>(null)
  const previous = useRef("")
  const next = useRef(navigate)
  next.current = navigate
  useLayoutEffect(() => {
    const element = frame.current
    const slot = element?.parentElement
    if (!element || !slot) return
    const fit = () => {
      const room = slot.clientWidth
      const w =
        device === "full"
          ? room
          : device === "phone" || window.innerWidth <= 735
            ? Math.min(390, room)
            : Math.max(1220, room)
      const scale = Math.min(1, room / w) || 1
      Object.assign(element.style, {
        width: w + "px",
        height: Math.ceil(slot.clientHeight / scale) + "px",
        transform: "scale(" + scale + ")",
        left: Math.max(0, (room - w) / 2) + "px",
      })
    }
    const observer = new ResizeObserver(fit)
    observer.observe(slot)
    fit()
    return () => observer.disconnect()
  }, [device])
  useLayoutEffect(() => {
    const doc = frame.current?.contentDocument
    if (!doc) return
    const url = new URL(path, "https://nawla.invalid")
    const route = url.pathname.replace(/^\/(en\/)?/, "").replace(/\/$/, "")
    const current = routes(vm.store).get(route) ?? { kind: "home" }
    const language = url.pathname.startsWith("/en/") ? "en" : "ar"
    const context: Context = { store: vm.store, page: current, images: vm.images, language, meeting: true }
    const scroll = previous.current === path ? (doc.defaultView?.scrollY ?? 0) : 0
    previous.current = path
    doc.documentElement.lang = language
    doc.documentElement.dir = language === "ar" ? "rtl" : "ltr"
    doc.title = titleFor(context)
    if (!doc.head.querySelector("style,link")) {
      if (styles.kind === "inline") {
        const css = doc.createElement("style")
        css.textContent = styles.text
        doc.head.append(css)
      } else {
        const css = doc.createElement("link")
        css.rel = "stylesheet"
        css.href = styles.href
        doc.head.append(css)
      }
    }
    doc.body.innerHTML = renderToString(<Storefront c={context} />)
    const root = get(doc, "#shop")
    if (!vm.dirty) root.setAttribute("data-published", "")
    const cleanup = openShop({
      root,
      store: vm.store,
      thumbs: vm.images.thumbs,
      path,
      origin: vm.origin,
      meeting: true,
    })
    const follow = (e: MouseEvent) => {
      const view = doc.defaultView
      if (!view || !(e.target instanceof view.Element)) return
      const a = e.target.closest("a")
      if (!a) return
      const dest = a.getAttribute("href")
      if (!dest) return
      e.preventDefault()
      if (dest.startsWith("#!")) next.current(dest.slice(2))
      if (dest === "#studio") location.hash = "designs"
      if (dest === "#content") get(doc, "#content").focus()
    }
    doc.addEventListener("click", follow)
    doc.defaultView?.scrollTo(0, scroll)
    return () => {
      cleanup()
      doc.removeEventListener("click", follow)
    }
  }, [vm.store, vm.images, vm.origin, vm.dirty, path, styles])
  return (
    <div class={"scope scope-" + device}>
      <iframe title={vm.t("معاينة المتجر", "Shop preview")} ref={frame} />
    </div>
  )
}
