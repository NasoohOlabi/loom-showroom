import { createHash } from "node:crypto"
import { access, copyFile, mkdir, readFile, writeFile } from "node:fs/promises"
import sharp from "sharp"
import { collection, photoId, type Design } from "../src/catalog"
import type { Images, Picture } from "../src/media"
import type { Kit } from "../src/kit"
import { newId } from "../src/edition"

export const hash = (bytes: string | Buffer | Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex").slice(0, 12)

export async function publish(folder: string, id: string, ext: string, bytes: string | Buffer | Uint8Array) {
  const name = id + "." + hash(bytes) + "." + ext
  const path = "/assets/" + name
  await writeFile(folder + path, bytes)
  return path
}

export const fontList = [
  ["alexandria", "arabic", "wght"],
  ["aref-ruqaa", "arabic", "700"],
  ["dm-sans", "latin", "wght"],
  ["fraunces", "latin", "wght"],
] as const

export async function fonts(folder: string) {
  await mkdir(folder + "/licenses", { recursive: true })
  const paths: Record<string, string> = {}
  for (const [family, alphabet, weight] of fontList) {
    const from = "node_modules/@fontsource" + (weight === "wght" ? "-variable" : "") + "/" + family
    const raw = await readFile(from + "/files/" + [family, alphabet, weight, "normal.woff2"].join("-"))
    paths[family] = await publish(folder, family, "woff2", raw)
    await copyFile(from + "/LICENSE", folder + "/licenses/" + family + ".txt")
  }
  return paths
}

const cache = ".cache/images"
export async function socialImage(id: string, custom?: Buffer) {
  const raw = custom ?? (await readFile("photos/" + id + ".webp"))
  const hero = id === "bolts"
  const path = cache + "/share-" + hash(raw) + (hero ? "-wide" : "-square") + "-v1.jpg"
  try {
    return await readFile(path)
  } catch {
    const sized = hero ? sharp(raw).resize(1200, 630, { position: "left" }) : sharp(raw).resize(1080, 1080)
    const jpeg = await sized.jpeg({ quality: 79, mozjpeg: true }).toBuffer()
    await writeFile(path, jpeg)
    return jpeg
  }
}
type Job = { id: string; source: string; crop?: Design["swatch"]; custom?: Buffer }
async function makePicture(job: Job, dest: string): Promise<Picture> {
  const { id, source, crop } = job
  const bytes = job.custom ?? (await readFile("photos/" + source + ".webp"))
  const photo = sharp(bytes)
  const info = await photo.metadata()
  const width = crop?.[2] ?? info.width
  const height = crop?.[2] ?? info.height
  const wide = width > height
  const sizes = crop
    ? [112, 224]
    : wide
      ? [720, 1040, 1440, width]
      : id === "bolts-phone"
        ? [400, 640, 860, width]
        : [220, 360, 540, 760, width]
  const key = hash(bytes) + "-" + hash(JSON.stringify([crop, sharp.versions.sharp, "r1"]))
  async function encode(format: "avif" | "webp" | "jpg", size: number, quality: number) {
    const path = cache + "/" + key + "-" + size + "-" + quality + "." + format
    try {
      await access(path)
    } catch {
      const resize = photo.clone()
      if (crop) resize.extract({ left: crop[0], top: crop[1], width: crop[2], height: crop[2] })
      resize.resize({ width: size, withoutEnlargement: true })
      switch (format) {
        case "avif":
          resize.avif({ effort: 5, quality, chromaSubsampling: "4:2:0" })
          break
        case "jpg":
          resize.jpeg({ quality, mozjpeg: true })
          break
        case "webp":
          resize.webp({ effort: 5, quality })
          break
      }
      await resize.toFile(path)
    }
    return publish(dest, id + "-" + size, format, await readFile(path))
  }
  const sources: Picture["sources"] = []
  for (const size of sizes) {
    const quality = crop ? 56 : wide || id === "bolts-phone" ? 47 : size < 600 ? 43 : 51
    sources.push({ width: size, url: await encode("avif", size, quality) })
  }
  return { width, height, src: await encode("webp", crop ? 150 : wide ? 1280 : 680, 78), sources }
}

export async function uploadBytes(kit: Kit) {
  const results: Record<string, Buffer> = {}
  for (const entry of kit.edition.extras) {
    const id = newId(entry)
    if (entry.art === "lemon") {
      results[id + "-roll"] = await readFile("photos/lemon-roll.webp")
      continue
    }
    const src = kit.uploads[id]
    if (!src) throw Error("Missing image " + id)
    const raw = Buffer.from(src.slice(src.indexOf(",") + 1), "base64")
    const photo = sharp(raw, { limitInputPixels: 4000000 })
    if (!["webp", "jpeg"].includes((await photo.metadata()).format)) throw Error("Invalid upload " + id)
    results[id + "-roll"] = await photo.resize(960, 1200).webp({ quality: 90 }).toBuffer()
  }
  return results
}

export async function prepareMedia(dest: string, extra: Record<string, Buffer> = {}): Promise<Images> {
  await mkdir(cache, { recursive: true })
  await mkdir(dest + "/assets", { recursive: true })
  const photos: Images["photos"] = {}
  const thumbs: Images["thumbs"] = {}
  const jobs: Job[] = ["bolts", "bolts-phone", "courtyard"].map((id) => ({ id, source: id }))
  jobs.push(
    { id: "lemon-roll", source: "lemon-roll" },
    { id: "lemon-swatch", source: "lemon-roll", crop: [315, 195, 460] },
  )
  for (const [source, custom] of Object.entries(extra)) {
    jobs.push(
      { id: source, source, custom },
      { id: source.replace(/-roll$/, "-swatch"), source, custom, crop: [240, 215, 470] },
    )
  }
  for (const d of collection) {
    jobs.push({ id: d.id + "-swatch", source: photoId(d.items[0]), crop: d.swatch })
    for (const p of d.items) jobs.push({ id: photoId(p), source: photoId(p) })
  }
  // Limit parallel encoders so the first build also fits a small laptop.
  sharp.concurrency(2)
  async function worker() {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      photos[job.id] = await makePicture(job, dest)
      if (job.id === job.source && job.id.includes("-") && job.id !== "bolts-phone") {
        const thumbnail = await sharp(job.custom ?? "photos/" + job.id + ".webp")
          .resize(140, 175)
          .webp({ quality: 72 })
          .toBuffer()
        thumbs[job.id] = await publish(dest, job.id + "-thumb", "webp", thumbnail)
      }
    }
  }
  await Promise.all([worker(), worker(), worker()])
  return {
    photos: Object.fromEntries(Object.entries(photos).sort()),
    thumbs: Object.fromEntries(Object.entries(thumbs).sort()),
  }
}
