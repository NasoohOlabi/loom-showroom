import { createServer } from "node:http"
import { resolve, extname, sep } from "node:path"
import { readFile } from "node:fs/promises"
import { brotliCompressSync, constants, gzipSync } from "node:zlib"
import { fileURLToPath } from "node:url"

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".png": "image/png",
  ".pdf": "application/pdf",
  ".avif": "image/avif",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".xml": "application/xml",
  ".txt": "text/plain; charset=utf-8",
}

// Loopback for development and browser tests. The Railway upload contains only the generated files.
export function preview(port = 4173, dir = "dist", api) {
  const base = resolve(dir)
  const server = createServer(async (req, res) => {
    try {
      if (api && /^\/api\/chat(?:\/(?:history|rate))?$/.test(req.url)) return api.emit("request", req, res)
      if (!req.url || !["GET", "HEAD"].includes(req.method || "")) {
        res.writeHead(405).end()
        return
      }
      const url = new URL(req.url, "http://127.0.0.1")
      let path = decodeURIComponent(url.pathname)
      if (!extname(path) && !path.endsWith("/")) path += "/"
      if (path.endsWith("/")) path += "index.html"
      const file = resolve(base, "." + path)
      const ext = extname(file)
      if (!file.startsWith(base + sep) || !Object.hasOwn(types, ext)) throw Error("not found")
      let data = await readFile(file)
      const headers = {
        "Content-Type": types[ext],
        "Cache-Control": path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
        Vary: "Accept-Encoding",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
      }
      if (/\.(html|css|js|json|xml|svg)$/.test(file)) {
        if (req.headers["accept-encoding"]?.includes("br")) {
          data = brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } })
          headers["Content-Encoding"] = "br"
        } else if (req.headers["accept-encoding"]?.includes("gzip")) {
          data = gzipSync(data)
          headers["Content-Encoding"] = "gzip"
        }
      }
      headers["Content-Length"] = String(data.length)
      res.writeHead(200, headers).end(req.method === "HEAD" ? undefined : data)
    } catch {
      const blank = await readFile(resolve(base, "404.html")).catch(() => "Page missing")
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" }).end(blank)
    }
  })
  server.listen(port, "127.0.0.1")
  return server
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const port = Number(process.env.PORT ?? 4173)
  preview(port, process.argv[2]).on("listening", () => console.info("http://127.0.0.1:" + port))
}
