import { cuts, type Product, type Design } from "../catalog"

export function get<E extends Element = HTMLElement>(parent: ParentNode, selector: string): E {
  const match = parent.querySelector<E>(selector)
  if (!match) throw Error("Missing element " + selector)
  return match
}

// A preview switches documents without reloading the parent. Keep its selection even
// when the browser denies file URLs access to persistent storage.
const memory = new Map<string, string>()
export function storage(place: "localStorage" | "sessionStorage", prefix: string) {
  return {
    read(key: string): unknown {
      let raw = memory.get(prefix + key)
      try {
        raw ??= window[place].getItem(prefix + key) ?? undefined
      } catch {
        /* private browsing */
      }
      if (!raw) return null
      try {
        const value: unknown = JSON.parse(raw)
        return value
      } catch {
        return null
      }
    },
    write(key: string, value: unknown) {
      const raw = JSON.stringify(value)
      try {
        window[place].setItem(prefix + key, raw)
        memory.delete(prefix + key)
        return true
      } catch {
        memory.set(prefix + key, raw)
        return false
      }
    },
  }
}

export function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\p{M}ـ]/gu, "")
    .replace(/ة/g, "ه")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/[يى]/g, "ي")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[-_–]/g, "")
    .trim()
}
export function matches(query: string, p: Product, d: Design) {
  const cut = cuts[p.cut]
  const words = [
    d.name.ar,
    d.name.en,
    cut.title.ar,
    cut.title.en,
    d.id,
    cut.keywords,
    p.code,
    ...p.variants.map((v) => v.size),
  ]
  const hay = normalize(words.join(" "))
  return normalize(query)
    .split(/\s+/)
    .every((word) => hay.includes(word))
}

export async function clipboard(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    const field = document.createElement("textarea")
    field.value = value
    field.className = "copy-fallback"
    field.readOnly = true
    const focused = document.activeElement
    const container = document.querySelector("dialog[open]") || document.body
    container.append(field)
    field.select()
    try {
      return document.execCommand("copy")
    } catch {
      return false
    } finally {
      field.remove()
      if (focused instanceof HTMLElement) focused.focus({ preventScroll: true })
    }
  }
}
