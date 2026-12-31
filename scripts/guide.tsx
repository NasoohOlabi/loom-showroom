// Private presenter handout. Only the files explicitly listed by pack.py go in the meeting kit.
import { readFile, copyFile } from "node:fs/promises"
import { renderToString } from "preact-render-to-string"
import { fontList, hash } from "./media"
import { sheet, save, safeJson } from "./build-lib"
import { Code } from "../src/studio/qr"
import { readKit, serialize } from "../src/kit"
import { Blossom } from "../src/view/icons"
import { siteOrigin } from "./site"

const origin = siteOrigin()
const { printKey, fontPaths, origin: builtOrigin } = await Bun.file(".cache/manifest.json").json()
const release = await Bun.file("output/pdf/edition.json").json()
const prices = await readFile("dist/Nawla-prices.pdf")
if (origin !== builtOrigin || release.key !== printKey || release.digest !== hash(prices))
  throw Error("Build the matching price book before packaging this presentation")
const guide = await readFile("docs/pitch-ar.md", "utf8")
const campaign = await readFile("docs/campaign.md", "utf8")
const drafts = ["dar-rumman.json", "lemon-house.json"]
for (const name of drafts) {
  const kit = readKit(await Bun.file("examples/" + name).json())
  await save("meeting/drafts/" + name, serialize(kit) + "\n")
}
if (!origin || !guide.includes(origin + "/") || !campaign.includes(origin + "/"))
  throw Error("Review the addresses in the presenter notes first")
const fontData: Record<string, string> = {}
let notices = ""
for (const [family] of fontList) {
  fontData[family] =
    "data:font/woff2;base64," + (await readFile("dist" + fontPaths[family])).toString("base64")
  notices += family + "\n" + (await readFile("dist/licenses/" + family + ".txt", "utf8")) + "\n"
}
const css = sheet(fontData) + (await readFile("scripts/guide.css", "utf8"))
const links = [
  ["المتجر", "/"],
  ["دليل النقشات", "/prints/pomegranate/"],
  ["حملة الياسمين", "/c/jasmine/?via=post"],
  ["طلب سريع", "/order/"],
  ["تعديل مباشر", "/studio/#edit"],
  ["الحملة", "/studio/#campaign"],
  ["التكلفة", "/studio/#cost"],
] as const
const examples = [
  ["jasmine-post", "منشور الياسمين"],
  ["pomegranate-story", "قصّة الرمّان"],
  ["olive-counter", "بطاقة الزيتون"],
] as const
const md = (s: string) =>
  Bun.markdown.html(s.replace(/^# .*\r?\n/, "")).replace(/(\d+ × \d+)/g, '<bdi dir="ltr">$1</bdi>')
function Guide() {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="referrer" content="no-referrer" />
        <title>الغبرة · دليل الاجتماع</title>
        <style dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body>
        <header>
          <div class="wrap mast">
            <span class="mark">
              <Blossom size={35} />
              الغبرة
            </span>
            <nav aria-label="أقسام الملف">
              <a href="#walk">دليل العرض</a>
              <a href="#samples">مواد الحملة</a>
              <a href="#plan" lang="en">
                Campaign plan
              </a>
            </nav>
          </div>
        </header>
        <main class="wrap">
          <section class="lead">
            <div class="start">
              <div class="label">دليل مقدّم العرض · دمشق</div>
              <h1>من النقشة إلى الطلب</h1>
              <p>
                دع صاحب المحل يختار نقشة، ثم حضّر معه طلباً وجرّب تغيير السعر أمامه. كلّ الأرقام والأصناف أمثلة،
                ولا تُرسل أي رسالة.
              </p>
              <div class="actions">
                <a class="button" href={origin + "/"}>
                  افتح المتجر المباشر
                </a>
                <a class="button" href={origin + "/studio/"}>
                  استوديو العرض
                </a>
              </div>
            </div>
            <a class="scan" href={origin + "/c/jasmine/?via=post"}>
              <Code value={origin + "/c/jasmine/?via=post"} />
              <strong>جرّب الحملة بهاتفك</strong>
              <small>
                افتح الكاميرا وامسح الرمز
                <br />
                يتطلّب اتصالاً بالإنترنت
              </small>
            </a>
          </section>
          <section class="local">
            <h2>بدون إنترنت</h2>
            <div>
              <a href="Nawla.html#!/">المتجر</a>
              <a href="Nawla.html#!/c/jasmine/?via=post">حملة الياسمين</a>
              <a href="Nawla.html#!/order/">طلب سريع</a>
              <a href="Nawla.html#edit">تعديل مباشر</a>
              <a href="Nawla.html#campaign">مصمّم الإعلان</a>
              <a href="Nawla.html#cost">التكلفة</a>
              <a href="Nawla-prices.pdf">
                دليل الأسعار <bdi>PDF</bdi>
              </a>
            </div>
          </section>
          <div id="walk" class="walk">
            <article dangerouslySetInnerHTML={{ __html: md(guide) }} />
            <aside>
              <h2>روابط الموقع المباشر</h2>
              {links.map(([name, path]) => (
                <a href={origin + path}>
                  {name}
                  <span aria-hidden="true">↖</span>
                </a>
              ))}
              <h3>للتأكّد من الحساب</h3>
              <dl>
                <div>
                  <dt>
                    لفّتان <bdi>F-01</bdi>
                  </dt>
                  <dd>14,700 ل.س</dd>
                </div>
                <div>
                  <dt>
                    ربطة <bdi>B-01</bdi>
                  </dt>
                  <dd>7,520 ل.س</dd>
                </div>
                <div>
                  <dt>قبل الشحن</dt>
                  <dd>22,220 ل.س</dd>
                </div>
              </dl>
            </aside>
          </div>
          <section id="samples">
            <h2>مواد الحملة</h2>
            <p>
              افتح الصورة بحجمها الكامل أو اختر النسخة الإنكليزية. استخدم رابط القصّة من ملف النصوص مع ملصق
              الرابط.
            </p>
            <div class="posters">
              {examples.map(([slug, name]) => (
                <figure>
                  <a href={"campaign/" + slug + "-ar.png"}>
                    <img src={"campaign/" + slug + "-ar.png"} alt={name} loading="lazy" />
                  </a>
                  <figcaption>
                    {name}
                    <a href={"campaign/" + slug + "-en.png"} lang="en">
                      English
                    </a>
                  </figcaption>
                </figure>
              ))}
            </div>
            <div class="actions">
              <a href="campaign/captions-ar.txt">نصوص عربية مع الروابط</a>
              <a href="campaign/captions-en.txt" lang="en">
                English captions and links
              </a>
            </div>
          </section>
          <article id="plan" lang="en" dir="ltr">
            <h2>Campaign plan</h2>
            <div
              dangerouslySetInnerHTML={{
                __html: md(campaign).replaceAll("<blockquote>", '<blockquote dir="rtl" lang="ar">'),
              }}
            />
          </article>
        </main>
        <footer class="wrap">الغبرة · مجموعة تجريبية لاجتماع صاحب المحل</footer>
        <script
          type="application/json"
          id="licenses"
          dangerouslySetInnerHTML={{ __html: safeJson(notices) }}
        />
      </body>
    </html>
  )
}
const html = await new HTMLRewriter()
  .on("a", {
    element(el) {
      const href = el.getAttribute("href") ?? ""
      if (href.startsWith("#")) return
      const draft = drafts.find((name) => href === "../examples/" + name)
      if (draft) {
        el.setAttribute("href", "drafts/" + draft)
        el.setAttribute("download", draft)
        return
      }
      el.setAttribute("target", "_blank")
      el.setAttribute("rel", "noopener noreferrer")
    },
  })
  .transform(new Response(renderToString(<Guide />)))
  .text()
await copyFile("dist/Nawla-prices.pdf", "meeting/Nawla-prices.pdf")
await save("meeting/Start.html", "<!doctype html>" + html)
console.info("Meeting notes and resources in meeting/Start.html")
