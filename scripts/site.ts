/** Canonical target for social previews and links in the portable file. */
export function siteOrigin() {
  const raw = process.env.SITE_ORIGIN ?? "https://nawla.up.railway.app"
  if (!raw) return ""
  const url = new URL(raw)
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password)
    throw Error("Set SITE_ORIGIN to a public web address")
  return url.origin
}
