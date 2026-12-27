// Run after a default build. Exercise the exact same import path used for a client
// export, including an uploaded WebP, then restore the normal build in finally.
import { readFile } from "node:fs/promises"
import { save } from "./build-lib"
import { readKit, serialize } from "../src/kit"

const file = ".cache/example-changes.json"
const base = readKit(await Bun.file("store.json").json())
const ed = base.edition
const number = "9001"
const image = await readFile("photos/olive-roll.webp")
const fixture = readKit({
  ...ed,
  entrance: "prints",
  brand: { ar: "بيت الياسمين", en: "Jasmine House" },
  homewear: false,
  ink: "olive",
  mode: "retail",
  featured: "fabric-" + number,
  rates: [{ code: "F-01", size: "150", retail: 390, wholesale: 299 }],
  extras: [
    {
      number,
      name: { ar: "زيتون الشام", en: "Damascus olive" },
      art: "upload",
      width: 155,
      metres: 35,
      retail: 280,
      wholesale: 215,
    },
  ],
  uploads: { ["fabric-" + number]: "data:image/webp;base64," + image.toString("base64") },
})
function execute(task: string, ...args: string[]) {
  const result = Bun.spawnSync([process.execPath, task, ...args], { stdout: "inherit", stderr: "inherit" })
  if (result.exitCode !== 0) throw Error("Failed " + task)
}
const expect = (condition: boolean, message: string) => {
  if (!condition) throw Error(message)
}
await save(file, serialize(fixture))
try {
  execute("scripts/build.tsx", "--kit", file)
  execute("scripts/audit.ts", "--kit", file)
  const [ar, en, product, landing] = await Promise.all(
    ["index", "en/index", "en/products/f-01/index", "c/fabric-9001/index"].map((s) =>
      Bun.file("dist/" + s + ".html").text(),
    ),
  )
  expect(
    !!ar?.includes("بيت الياسمين") && ar.includes('data-page="print"') && ar.includes("زيتون الشام"),
    "Arabic front",
  )
  expect(
    !!en?.includes("Jasmine House") && en.includes("Damascus olive") && en.includes('data-tier="retail"'),
    "English front",
  )
  expect(!!product?.includes("299 SYP") && product.includes("390 SYP"), "Both rates")
  expect(!!landing?.includes("F-9001") && landing.includes("155 سم"), "Campaign and size")
  expect(!(await Bun.file("dist/homewear/index.html").exists()), "Removed category")
  expect(
    !(await Bun.file("dist/Nawla-prices.pdf").exists()) && !en?.includes("Nawla-prices.pdf"),
    "Old sheet suppressed",
  )
  expect(!en?.includes("base64,"), "No uploaded data embedded on customer pages")
  console.log(
    "Verified a custom export with an uploaded product, new home, hidden category and updated rates.",
  )
} finally {
  execute("scripts/build.tsx")
  execute("scripts/audit.ts")
}
