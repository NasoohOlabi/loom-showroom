# Security and privacy

Report a concern through [GitHub private vulnerability reporting](https://github.com/NasoohOlabi/loom-showroom/security/advisories/new). Include the page, the affected version or date, what you observed and the expected behaviour. Remove real customer information, credentials and private artwork from examples.

## What this demo exposes

Nawla is a static, publicly readable catalog. Both languages, pricing tiers, photos, the downloadable handout and the studio are public. The sample prices are fictional. The `noindex` tag tells search engines to leave the demo out of results. Anyone with the URL can still open it.

- The order list stores product IDs, dimensions, quantities and pricing modes in the browser. Favourites and the selected mode also persist locally. The campaign reference is kept in the current tab.
- The WhatsApp preview stays in the open form. Copying an inquiry puts it on the device clipboard. The preview has no recipient or payment step. In the public store, **Place order** sends the name, phone number, city, note and selected items to the order service. A paired store can offer a separate WhatsApp follow-up link. Treat customer information, pairing codes and tracking codes as private.
- A random key in browser storage grants access to the conversation and the latest order status from that browser. Clear site data before sharing a device. The service stores a hash of the key. It keeps orders, transcripts, staff corrections and ratings on a persistent SQLite volume. The catalog assistant sends text, recent context and catalog details to OpenAI. Leave personal information out of chat. The WhatsApp lookup scopes recent orders to the sender’s number. Establish a retention schedule and access process before a commercial launch.
- The studio runs in the browser and cannot publish changes. Local edits and uploaded photos can persist on that device and in exported files. Use the reset controls and clear site data on a shared device. Review a proposed export privately before using it as public content.
- Treat any copied total as an inquiry. A seller must verify prices, availability and delivery before accepting an order. Private wholesale terms would need server-side access control.

## Release checks

The [workflow](.github/workflows/storefront.yml) runs pull requests with read-only repository access. Only the production job on `main` uses the GitHub environment. Its upload step receives a Railway project token scoped to the production environment. This token can reach other services in that environment, so review workflow edits carefully. Never use an account token, a chat API key or an admin password for deployment. If the project token is exposed, revoke it on Railway and replace the environment secret before publishing again.

Use the locked Bun dependencies and a separate environment for optional print tools. For the static fallback keep Railway credentials in the CLI and the intended deployment target in the ignored `.local/railway.json`. Check the files staged for publication. The two deployable directories are `dist` for the website and `artifacts/service` for the order service. Follow the [release procedure](docs/operations.md#github-actions).

```sh
bun install --frozen-lockfile
bun install --cwd service --frozen-lockfile --ignore-scripts
bun audit --audit-level=low
bun run check
bun run test
bun run build
bun run audit:site
bun run test:service
bun run package:service
bun run e2e
```

For the optional handout, run [pip-audit](https://pypi.org/project/pip-audit/) against the resolved packages in the print environment. Rebuild the kit after changes to the price list or images. The PDF verifier checks the expected destination of each item and QR link, and rejects unexpected document actions or attachments.

CI checks the WhatsApp worker lockfile with [cargo-audit](https://github.com/RustSec/rustsec/tree/main/cargo-audit). Security advisories and unsound dependencies stop the release. Maintenance notices remain visible in the log. One indirect build dependency, `proc-macro-error2`, has an [unmaintained notice](https://rustsec.org/advisories/RUSTSEC-2026-0173.html). Check whether the next worker update removes it.

CI runs [Gitleaks](https://github.com/gitleaks/gitleaks) on tracked files and both deployment directories. The scanner tests that its exception for two adjacent Cargo package names still detects a test value in the same file. Before publishing, also review the branch history locally. Avoid posting scanner output that contains credentials.

```sh
cargo audit --file service/worker/Cargo.lock --no-yanked --deny unsound
gitleaks git --log-opts=main --redact=100 .
gitleaks dir --redact=100 dist
gitleaks dir --config .gitleaks.toml --redact=100 artifacts/service
bun run audit:live
```

The live check expects the HTTP homepage to redirect to the configured HTTPS host. It checks every generated public file and a missing page against the build. It verifies the security headers, rejects unexpected redirects and cookies, and checks asset caching and compression. The [browser checks](tests/e2e/support.ts) watch for writes and requests to other origins in the tested journeys.

## Limits

The [response policy](scripts/security.ts) allows scripts from the same origin. Inline styles support the responsive preview, product placement and the no-script fallback. Never allow arbitrary HTML, styles or scripts in catalog fields. The current [`.app` domain uses HSTS preloading](https://www.registry.google/domains/app/). Review TLS, redirects and HSTS again when moving to a custom domain.

The service suite uses synthetic data to check price validation, browser isolation, tracking, admin access, ratings and staff takeover. Live checks use unauthenticated reads and preflight requests. They never submit a public order, pair WhatsApp or exercise a real conversation. The dashboard uses one shared admin password. Keep access restricted, rotate it when staff change and review the need for individual accounts and a retention policy before expanding access.
