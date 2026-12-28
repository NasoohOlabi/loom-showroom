import { watch } from "node:fs"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { preview } from "./serve.mjs"

const port = Number(process.env.PORT ?? 4173)
const args = process.argv.slice(2)
let api
if (process.argv.includes("--lmstudio")) {
  args.splice(args.indexOf("--lmstudio"), 1)
  const { localApp } = await import("./lmstudio.mjs")
  api = localApp(".local/lmstudio")
}
let serving = false,
  building = false,
  pending = false,
  timer

async function build() {
  pending = true
  if (building) return
  building = true
  try {
    while (pending) {
      pending = false
      const child = spawn("bun", ["scripts/build.tsx", ...args], { stdio: "inherit", windowsHide: true })
      const [status] = await once(child, "exit")
      if (status !== 0) {
        console.warn("Build failed. Save your changes to try again.")
        continue
      }
      if (!serving) {
        const app = preview(port, "dist", api)
        await once(app, "listening")
        console.info("Open http://127.0.0.1:" + port + "/")
        serving = true
      } else console.info("Rebuilt. Refresh the browser.")
    }
  } finally {
    building = false
  }
}
function changed() {
  clearTimeout(timer)
  timer = setTimeout(() => void build(), 150)
}
// Bun.build inputs such as stylesheets and the browser entry are separate
// from the generator's own module graph. Watch both, along with store data.
for (const dir of ["src", "scripts", "photos"]) watch(dir, { recursive: true }, changed)
const kit = args.indexOf("--kit")
watch(kit < 0 ? "store.json" : args[kit + 1], changed)
await build()
