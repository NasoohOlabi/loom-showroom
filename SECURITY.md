# Security and privacy

Report a concern through [GitHub private vulnerability reporting](https://github.com/NasoohOlabi/loom-showroom/security/advisories/new). Include the page, the affected version or date, what you observed and the expected behaviour. Remove real customer information, credentials and private artwork from examples.

## What this demo exposes

Nawla is a static, publicly readable catalog. Both languages, pricing tiers, photos, the downloadable handout and the studio are public. The sample prices are fictional. The `noindex` tag tells search engines to leave the demo out of results. Anyone with the URL can still open it.

- The order list stores product IDs, dimensions, quantities and pricing modes in the browser. Favourites and the selected mode also persist locally. The campaign reference is kept in the current tab.
- Delivery city, notes and the edited inquiry stay in the open form. Copying an inquiry puts it on the device clipboard. This release has no WhatsApp recipient, payment flow or customer database. The hosting provider still receives ordinary web requests.
- The studio runs in the browser and cannot publish changes. Local edits and uploaded photos can persist on that device and in exported files. Use the reset controls and clear site data on a shared device. Review a proposed export privately before using it as public content.
- Treat any copied total as an inquiry. A seller must verify prices, availability and delivery before accepting an order. Private wholesale terms would need server-side access control.

## Release checks

Use the locked Bun dependencies and a separate environment for optional print tools. Keep Railway credentials in the CLI and the intended deployment target in the ignored `.local/railway.json`. Check the files staged for publication. Deploy only the generated `dist` directory after following the [release procedure](docs/operations.md).

```sh
bun install --frozen-lockfile
bun audit --audit-level=low
bun run check
bun run test
bun run build
bun run audit:site
bun run e2e
```

For the optional handout, run [pip-audit](https://pypi.org/project/pip-audit/) against the resolved packages in the print environment. Rebuild the kit after changes to the price list or images. The PDF verifier checks the expected destination of each item and QR link, and rejects unexpected document actions or attachments.

Run [Gitleaks](https://github.com/gitleaks/gitleaks) on the branch intended for publication and the actual deployment files. Review any findings locally. Avoid posting scanner output that contains credentials.

```sh
gitleaks git --log-opts=main --redact=100 .
gitleaks dir --redact=100 dist
bun run audit:live
```

The live check expects the HTTP homepage to redirect to the configured HTTPS host. It checks every generated public file and a missing page against the build. It verifies the security headers, rejects unexpected redirects and cookies, and checks asset caching and compression. The [browser checks](tests/e2e/support.ts) watch for writes and requests to other origins in the tested journeys.

## Limits

The [response policy](scripts/security.ts) allows scripts from the same origin. Inline styles support the responsive preview, product placement and the no-script fallback. Never allow arbitrary HTML, styles or scripts in catalog fields. The current [`.app` domain uses HSTS preloading](https://www.registry.google/domains/app/). Review TLS, redirects and HSTS again when moving to a custom domain.

These release checks cover the static demo. Reassess authentication, server-side price checks, data retention and messaging permissions before adding accounts, live orders, payments or automated follow-up.
