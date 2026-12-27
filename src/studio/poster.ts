import qrCode from "qrcode-generator"
import { money, type Locale } from "../catalog"
import type { Ink } from "../edition"
import { inks } from "../edition"

export type Placement = "post" | "story" | "counter"
type Art = {
  source: string
  fallback: string
  language: Locale
  brand: string
  ink: Ink
  headline: string
  line: string
  price: number
  sku: string
  placement: Placement
  link: string
}

function flower(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  for (let i = 0; i < 5; i++) {
    ctx.beginPath()
    ctx.moveTo(-2, -3)
    ctx.bezierCurveTo(-14, -18, -9, -30, 0, -29)
    ctx.bezierCurveTo(10, -29, 12, -15, 2, -3)
    ctx.lineTo(0, -10)
    ctx.bezierCurveTo(5, -20, 1, -24, 0, -23)
    ctx.bezierCurveTo(-3, -21, -4, -16, 0, -10)
    ctx.closePath()
    ctx.fill("evenodd")
    ctx.rotate((Math.PI * 2) / 5)
  }
  ctx.beginPath()
  ctx.arc(0, 0, 3, 0, 2 * Math.PI)
  ctx.fill()
  ctx.restore()
}

function qr(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, target: number) {
  const code = qrCode(0, "M")
  code.addData(value)
  code.make()
  const n = code.getModuleCount()
  const step = Math.floor(target / (n + 8))
  const offset = Math.floor((target - step * n) / 2)
  ctx.save()
  ctx.fillStyle = "#fff"
  ctx.fillRect(x, y, target, target)
  ctx.fillStyle = "#111725"
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      if (code.isDark(r, c)) ctx.fillRect(x + offset + c * step, y + offset + r * step, step, step)
    }
  ctx.restore()
}

export async function makeArtwork(canvas: HTMLCanvasElement, model: Art, signal: AbortSignal) {
  const ar = model.language === "ar"
  const direction = ar ? "rtl" : "ltr"
  const font = ar ? "Alexandria" : "DM"
  const headline = ar ? "Ruqaa" : "Fraunces"
  const theme = inks[model.ink]
  const image = new Image()
  const loadImage = async () => {
    image.src = model.source
    try {
      await image.decode()
    } catch {
      if (model.fallback === model.source) throw Error("Image not available")
      image.src = model.fallback
      await image.decode()
    }
  }
  await Promise.all([
    loadImage(),
    document.fonts.load('700 90px "' + headline + '"'),
    document.fonts.load('600 40px "' + font + '"'),
  ])
  if (signal.aborted) return
  const story = model.placement === "story"
  const square = model.placement === "counter"
  const h = story ? 1920 : square ? 1080 : 1350
  canvas.width = 1080
  canvas.height = h
  const ctx = canvas.getContext("2d")
  if (!ctx) throw Error("Canvas unavailable")
  ctx.direction = direction
  ctx.textAlign = "start"
  ctx.textBaseline = "alphabetic"
  const gold = "#f4d87a"
  const paper = "#fffdf2"
  const start = ar ? 1010 : 70
  const edge = ar ? 70 : 1010
  const top = story ? 245 : square ? 124 : 150
  const bottom = h - (story ? 572 : square ? 340 : 385)
  const label = (
    value: string,
    family: string,
    size: number,
    weight: number,
    max: number,
    x: number,
    baseline: number,
  ) => {
    ctx.font = weight + " " + size + "px " + family + ", Arial, sans-serif"
    while (ctx.measureText(value).width > max && size > 22) {
      size -= 2
      ctx.font = weight + " " + size + "px " + family + ", Arial, sans-serif"
    }
    ctx.fillText(value, x, baseline, max)
  }
  ctx.fillStyle = theme.color
  ctx.fillRect(0, 0, 1080, h)
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, 1080, top)
  ctx.fillStyle = theme.color
  flower(ctx, start + (ar ? -29 : 29), top - 70, 1.15)
  label(model.brand, headline, 72, 700, 460, start + (ar ? -86 : 86), top - 53)
  ctx.textAlign = "end"
  label(ar ? "أقمشة بالجملة" : "Wholesale cotton", font, 34, 550, 435, edge, top - 55)
  ctx.textAlign = "start"
  const scale = Math.max(1080 / image.naturalWidth, (bottom - top) / image.naturalHeight)
  const w = image.naturalWidth * scale,
    height = image.naturalHeight * scale
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, top, 1080, bottom - top)
  ctx.clip()
  ctx.drawImage(image, (1080 - w) / 2, top + (bottom - top - height) * 0.37, w, height)
  ctx.restore()
  ctx.fillStyle = paper
  ctx.fillRect(58, top + 42, 155, 63)
  ctx.fillStyle = theme.color
  ctx.direction = "ltr"
  ctx.textAlign = "center"
  label(model.sku, "Arial", 32, 700, 135, 135, top + 85)
  ctx.textAlign = "start"
  ctx.direction = direction
  ctx.fillStyle = gold
  ctx.fillRect(0, bottom - 5, 1080, 5)
  const showQr = !!model.link && !story
  const area = showQr ? 690 : 940
  ctx.fillStyle = paper
  label(model.headline, headline, square ? 88 : 100, 700, area, start, bottom + 116)
  label(model.line, font, 34, 450, area, start, bottom + 192)
  ctx.fillStyle = gold
  label(
    money(model.price, model.language) + (ar ? " للمتر" : " / metre"),
    font,
    54,
    650,
    area,
    start,
    bottom + 282,
  )
  if (showQr) {
    qr(ctx, model.link, ar ? 62 : 782, bottom + 55, 235)
  } else if (story) {
    ctx.fillStyle = paper
    label(ar ? "شاهد النقشة والقياسات" : "View the print and sizes", font, 34, 500, 930, start, bottom + 368)
  }
  ctx.fillStyle = paper
  ctx.textAlign = "center"
  const end = story ? h - 85 : h - 24
  label(ar ? "نموذج تجريبي  ·  السعر للتوضيح" : "Concept  ·  Sample price", font, 21, 400, 900, 540, end)
}
