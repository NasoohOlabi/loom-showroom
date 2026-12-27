export type Picture = {
  width: number
  height: number
  src: string
  sources: { url: string; width: number }[]
}
export type Photos = Record<string, Picture>
export type Images = {
  photos: Photos
  thumbs: Record<string, string>
}
export function lookup(photos: Photos, id: string) {
  const img = photos[id]
  if (!img) throw Error("No photograph for " + id)
  return img
}
export function sources(pic: Picture, cap = Infinity) {
  return (
    pic.sources
      .filter((s) => s.width <= cap)
      .map((s) => s.url + " " + s.width + "w")
      .join(", ") || undefined
  )
}
