import { expect, test } from "bun:test"
import { securityHeaders, securityProblems } from "../../scripts/security"
import { safeJson } from "../../scripts/build-lib"

test("the public response contract isolates scripts and disallows framing and plugins", () => {
  const directives = securityHeaders["Content-Security-Policy"].split("; ")
  for (const value of [
    "default-src 'self'",
    "script-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ])
    expect(directives).toContain(value)
  expect(securityHeaders["X-Content-Type-Options"]).toBe("nosniff")
  expect(securityHeaders["Referrer-Policy"]).toBe("no-referrer")
  expect(securityHeaders["X-Frame-Options"]).toBe("DENY")
  expect(securityHeaders["Permissions-Policy"]).toBe("camera=(), microphone=(), geolocation=()")
})

test("the live audit checks every protection and flags unexpected cookies without recording them", () => {
  expect(securityProblems(new Headers(securityHeaders))).toEqual([])
  for (const name of Object.keys(securityHeaders)) {
    const changed = new Headers(securityHeaders)
    changed.delete(name)
    expect(securityProblems(changed)).toEqual(["Missing or unexpected " + name])
    changed.set(name, "unexpected")
    expect(securityProblems(changed)).toHaveLength(1)
  }
  const headers = new Headers(securityHeaders)
  headers.append("Set-Cookie", "sample=demo")
  expect(securityProblems(headers)).toEqual(["Unexpected Set-Cookie"])
})

test("embedded catalog data preserves multilingual text without emitting markup", () => {
  const source = { label: "قماش < 5m & 100% cotton" }
  const encoded = safeJson(source)
  expect(encoded).not.toContain("<")
  expect(JSON.parse(encoded)).toEqual(source)
})
