import type { Locale } from "../catalog"
import type { Store } from "../edition"
import type { Kit } from "../kit"
import type { Images } from "../media"

export type Payload = {
  defaults: Kit
  images: Images
  styles: { kind: "inline"; text: string } | { kind: "link"; href: string }
  origin: string
}
export type Language = { lang: Locale; t: (ar: string, en: string) => string }
export type ViewModel = Language & {
  kit: Kit
  base: Kit
  store: Store
  images: Images
  origin: string
  dirty: boolean
  notice: (message: string) => void
  update: (next: Kit) => void
  go: (path: string) => void
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.download = name
  a.href = url
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export async function compressPhoto(file: File) {
  if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) || file.size > 16000000)
    throw Error("Choose a JPEG, PNG, AVIF or WebP under 16 MB")
  const bitmap = new Image()
  const local = URL.createObjectURL(file)
  bitmap.src = local
  try {
    await bitmap.decode()
    const canvas = document.createElement("canvas")
    canvas.width = 960
    canvas.height = 1200
    const paint = canvas.getContext("2d")
    if (!paint) throw Error("Canvas unavailable")
    const factor = Math.max(960 / bitmap.width, 1200 / bitmap.height)
    const w = bitmap.width * factor,
      h = bitmap.height * factor
    paint.fillStyle = "#fffefa"
    paint.fillRect(0, 0, 960, 1200)
    paint.drawImage(bitmap, (960 - w) / 2, (1200 - h) / 2, w, h)
    let photo = canvas.toDataURL("image/webp", 0.86)
    if (!photo.startsWith("data:image/webp")) photo = canvas.toDataURL("image/jpeg", 0.84)
    if (photo.length > 960000) photo = canvas.toDataURL("image/jpeg", 0.72)
    if (photo.length > 960000) throw Error("Photo cannot be reduced")
    return photo
  } finally {
    URL.revokeObjectURL(local)
  }
}
