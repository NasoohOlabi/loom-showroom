import { isRecord, newId, readEdition, type Edition } from "./edition"
import { lookup, type Images } from "./media"
export type Kit = { edition: Edition; uploads: Record<string, string> }
export const blankKit = (edition: Edition): Kit => ({ edition, uploads: {} })

export function readKit(input: unknown): Kit {
  if (!isRecord(input)) throw Error("Expected a showroom file")
  const edition = readEdition(input)
  const uploads: Record<string, string> = {}
  for (const fabric of edition.extras) {
    if (fabric.art !== "upload") continue
    const id = newId(fabric)
    const photo = isRecord(input.uploads) ? input.uploads[id] : undefined
    if (
      typeof photo !== "string" ||
      photo.length > 960000 ||
      !/^data:image\/(?:webp;base64,UklGR|jpeg;base64,\/9j\/)[a-zA-Z0-9+/]+={0,2}$/.test(photo)
    ) {
      throw Error("A compressed WebP or JPEG photo is required for " + id)
    }
    uploads[id] = photo
  }
  return { edition, uploads }
}
export const serialize = (kit: Kit) => JSON.stringify({ ...kit.edition, uploads: kit.uploads }, null, 2)

export function withAdditions(images: Images, current: Kit): Images {
  const photos = { ...images.photos },
    thumbs = { ...images.thumbs }
  for (const fabric of current.edition.extras) {
    const id = newId(fabric)
    const upload = current.uploads[id]
    if (upload) {
      photos[id + "-roll"] = { width: 960, height: 1200, src: upload, sources: [] }
      photos[id + "-swatch"] = { width: 160, height: 160, src: upload, sources: [] }
      thumbs[id + "-roll"] = upload
    } else if (fabric.art === "lemon") {
      photos[id + "-roll"] = lookup(images.photos, "lemon-roll")
      photos[id + "-swatch"] = lookup(images.photos, "lemon-swatch")
      thumbs[id + "-roll"] = images.thumbs["lemon-roll"] || lookup(photos, id + "-roll").src
    } else {
      lookup(photos, id + "-roll")
    }
  }
  return { photos, thumbs }
}
