import { readFile, mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import assert from "node:assert/strict"

const release = process.argv[2] || "artifacts/service"
const base = "https://nawla-chat-production.up.railway.app"
const origin = "https://nawla.up.railway.app"
const digest = (await readFile(join(release, "release.txt"), "utf8")).trim()
assert.match(digest, /^[0-9a-f]{64}$/)
const results = []
async function verify(path, expected, init = {}) {
  const res = await fetch(base + path, { ...init, redirect: "error", signal: AbortSignal.timeout(18000) })
  results.push({ path, method: init.method || "GET", status: res.status })
  assert.equal(res.status, expected, path + " returned " + res.status)
  assert.equal(res.headers.get("cache-control"), "no-store")
  assert.equal(res.headers.get("x-frame-options"), "DENY")
  assert.equal(res.headers.get("x-content-type-options"), "nosniff")
  assert(!res.headers.has("set-cookie"))
  assert.match(res.headers.get("content-security-policy") || "", /frame-ancestors 'none'/)
  return res
}
try {
  const health = await verify("/health", 200)
  assert.equal(health.headers.get("x-nawla-release"), digest)
  assert.equal(await health.text(), "ok")
  for (const [path, file] of [
    ["/admin", "admin.html"],
    ["/admin.js", "admin.js"],
    ["/wa.js", "wa.js"],
    ["/dashboard.js", "dashboard.js"],
    ["/desk.js", "desk.js"],
    ["/admin.css", "admin.css"],
    ["/admin-media.css", "admin-media.css"],
  ]) {
    const res = await verify(path, 200)
    assert(
      (await readFile(join(release, file))).equals(new Uint8Array(await res.arrayBuffer())),
      path + " differs from the verified release",
    )
  }
  for (const path of [
    "/api/admin/orders",
    "/api/admin/chats",
    "/api/admin/whatsapp",
    "/api/admin/demo",
    "/api/admin/assistant",
  ]) {
    const res = await verify(path, 401)
    await res.body?.cancel()
  }
  for (const path of ["/api/orders", "/api/chat", "/api/chat/history", "/api/chat/rate"]) {
    const res = await verify(path, 204, {
      method: "OPTIONS",
      headers: { Origin: origin, "Access-Control-Request-Method": "POST" },
    })
    assert.equal(res.headers.get("access-control-allow-origin"), origin)
    assert.equal(res.headers.get("access-control-allow-methods"), "POST")
  }
  const rejected = await verify("/api/chat", 403, {
    method: "OPTIONS",
    headers: { Origin: "https://example.invalid" },
  })
  assert(!rejected.headers.has("access-control-allow-origin"))
  console.log("Verified the live service release and", results.length, "read-only checks.")
} finally {
  await mkdir("artifacts", { recursive: true })
  await writeFile(
    "artifacts/live-service.json",
    JSON.stringify({ base, digest, checked: new Date().toISOString(), results }, null, 2),
  )
}
