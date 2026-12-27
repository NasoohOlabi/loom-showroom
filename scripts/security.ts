// The same policy covers the storefront, studio, downloads and error pages.
export const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": [
    "default-src 'self'",
    "connect-src 'self' https://nawla-chat-production.up.railway.app",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "script-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; "),
}

export function securityProblems(headers: Headers): string[] {
  const problems: string[] = []
  for (const [name, expected] of Object.entries(securityHeaders)) {
    if (headers.get(name) !== expected) problems.push("Missing or unexpected " + name)
  }
  // This is a static demo. Never save cookie values in audit output.
  if (headers.has("set-cookie")) problems.push("Unexpected Set-Cookie")
  return problems
}
