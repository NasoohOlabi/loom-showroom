import { createHash } from "node:crypto"
import { mkdir, readFile, readdir, writeFile, lstat } from "node:fs/promises"
import { join } from "node:path"

// Never upload a checkout, SQLite volume, local sessions or dependency cache.
// Only the public catalog from the tested build and these runtime files ship.
const source = [
  "Dockerfile",
  "package.json",
  "bun.lock",
  "worker/Cargo.toml",
  "worker/Cargo.lock",
  "worker/src/main.rs",
  "chat-server.mjs",
  "chat-admin.mjs",
  "chat.mjs",
  "shopping.mjs",
  "orders.mjs",
  "demo.mjs",
  "inbox.mjs",
  "agent.mjs",
  "whatsapp.mjs",
  "admin.html",
  "admin.js",
  "admin.css",
  "dashboard.js",
  "desk.js",
  "planner.mjs",
  "wa.js",
]
const dir = "artifacts/service"
const hash = createHash("sha256")
const expected = new Set([...source, "catalog.json", "admin-media.css", "release.txt"])
for (const part of ["artifacts", dir, dir + "/worker", dir + "/worker/src"]) {
  await mkdir(part, { recursive: true })
  const stat = await lstat(part)
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw Error("Unexpected output directory: " + part)
}
for (const name of await readdir(dir, { recursive: true })) {
  const stat = await lstat(join(dir, name))
  if (
    stat.isSymbolicLink() ||
    !(stat.isFile()
      ? expected.has(name.replaceAll("\\", "/"))
      : ["worker", "worker/src"].includes(name.replaceAll("\\", "/")))
  )
    throw Error("Unexpected service output: " + name)
}
async function stage(name, data) {
  const target = join(dir, name)
  if (!expected.has(name)) throw Error("Invalid service file")
  hash.update(name).update("\0").update(data).update("\0")
  await writeFile(target, data)
}
for (const file of source) {
  const path = join("service", file)
  if (!(await lstat(path)).isFile()) throw Error("Invalid service input: " + file)
  // These are all UTF-8 text files. Match Git's LF checkout on the Linux runner
  // even when a Windows developer has an older CRLF working copy.
  await stage(file, (await readFile(path, "utf8")).replaceAll("\r\n", "\n"))
}
await stage("admin-media.css", await readFile(".cache/admin-media.css"))
const { store } = JSON.parse(await readFile(".cache/manifest.json", "utf8"))
if (!store?.prints?.length || !store?.products?.length) throw Error("Build the storefront first")
await stage("catalog.json", JSON.stringify({ store: { products: store.products, prints: store.prints } }))
const id = hash.digest("hex")
await writeFile(join(dir, "release.txt"), id + "\n")
console.log("Prepared", expected.size, "service files with", store.products.length, "products. Release", id)
