import { makeStore, isRecord, readEdition } from "../edition"
import { get } from "./helpers"
import { openShop } from "./shop"

const release = document.querySelector<HTMLMetaElement>('meta[name="shop-release"]')?.content
if (release) {
  let checking = false
  const busy = () =>
    document.hidden || document.querySelector("dialog[open], input:focus, textarea:focus, select:focus")
  async function checkRelease() {
    if (checking || busy()) return
    checking = true
    try {
      const response = await fetch("/release.json", { cache: "no-store", signal: AbortSignal.timeout(8000) })
      if (!response.ok) return
      const next: unknown = await response.json()
      if (typeof next !== "string" || !/^[0-9a-f]{12}$/.test(next) || busy()) return
      if (next === release) {
        sessionStorage.removeItem("shop-update")
        return
      }
      // Avoid repeated reloads if an edge still serves the previous HTML.
      if (sessionStorage.getItem("shop-update") === next) return
      sessionStorage.setItem("shop-update", next)
      location.reload()
    } catch {
      // Offline tabs can continue shopping and retry on the next check.
    } finally {
      checking = false
    }
  }
  window.addEventListener("pageshow", checkRelease)
  document.addEventListener("visibilitychange", checkRelease)
  window.setInterval(checkRelease, 30000)
}

const settings = readEdition(JSON.parse(get(document, "#edition").textContent || "{}"))
const thumbs: unknown = JSON.parse(get(document, "#thumbnails").textContent || "{}")
const photos: Record<string, string> = {}
if (isRecord(thumbs)) {
  for (const [key, src] of Object.entries(thumbs)) if (typeof src === "string") photos[key] = src
}
openShop({
  root: get(document, "#shop"),
  store: makeStore(settings),
  thumbs: photos,
  meeting: false,
  path: location.href,
  origin: location.origin,
})

// Native lazy loading may fetch several screens of offscreen photography.
// Keep a small lead for scrolling, observing the already sized parent.
function reveal(parent: Element) {
  const slot = parent.querySelector<HTMLTemplateElement>("template[data-photo]")
  if (slot) slot.replaceWith(slot.content)
}
const near =
  typeof IntersectionObserver === "function"
    ? new IntersectionObserver(
        (entries) => {
          for (const entry of entries)
            if (entry.isIntersecting) {
              reveal(entry.target)
              near?.unobserve(entry.target)
            }
        },
        { rootMargin: "320px 0px" },
      )
    : undefined
for (const slot of document.querySelectorAll("template[data-photo]")) {
  if (slot.parentElement) {
    if (near) near.observe(slot.parentElement)
    else reveal(slot.parentElement)
  }
}
