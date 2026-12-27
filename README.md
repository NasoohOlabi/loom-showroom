# نَوْلة · Nawla

[![Storefront CI/CD](https://github.com/NasoohOlabi/loom-showroom/actions/workflows/storefront.yml/badge.svg?branch=main)](https://github.com/NasoohOlabi/loom-showroom/actions/workflows/storefront.yml)

A working Arabic-first textile showroom for a Damascus wholesale pitch. The name, textile photography, prices in Syrian pounds, sizes and pack rules are sample material. **Place order** on the public store submits a real order to the separate order service. Use the studio or **Preview WhatsApp message** to rehearse without contacting a seller. The preview has no recipient. Customers can choose a separate tracking link after checkout if the store has paired WhatsApp. There is no payment step.

[المتجر](https://nawla.up.railway.app/) · [English shop](https://nawla.up.railway.app/en/) · [Pitch studio](https://nawla.up.railway.app/studio/) · [Printable catalog](https://nawla.up.railway.app/Nawla-prices.pdf)

## The meeting

Start with the [Arabic five-minute walkthrough](docs/pitch-ar.md). The [campaign plan](docs/campaign.md) includes sample follow-ups and a scorecard. The studio offers three shopping experiences, a browser-local editor, an artwork generator and an operating cost model. Scan a QR with a real phone while the unmodified version is selected. Once a local change is made, the studio suppresses links to unpublished material.

| Try this | What the owner can verify |
| --- | --- |
| [Storefront](https://nawla.up.railway.app/) | Open a fabric from a pin on the photo. Switch buying mode and save a favourite. |
| [Print room](https://nawla.up.railway.app/prints/pomegranate/) | Compare one design on the roll, on a tablecloth and on a bed. |
| [Quick order](https://nawla.up.railway.app/order/) | Search by code, choose a size, combine whole rolls and packs, print the current selection. |
| [Campaign landing](https://nawla.up.railway.app/c/jasmine/?via=post) | Prepare an inquiry with the print, unit, quantity, subtotal, delivery city and campaign reference. |
| [Live edit](https://nawla.up.railway.app/en/studio/#edit) | Change a single price or all 12 fabric widths by a percentage and review the differences. Undo in one step. Change the name, colour or starting page. Add a new print and export a reviewed change file. |
| [Campaign](https://nawla.up.railway.app/en/studio/#campaign) | Switch language, print or placement. Download a PNG and copy an editable caption. Rehearse the customer journey. |
| [Costs](https://nawla.up.railway.app/en/studio/#cost) | Enter annual domain cost, monthly plan share, support and ad budget in USD. See monthly, annual and pre-ad totals. |

For a meeting without internet, open **meeting/Nawla.html** after building. It includes both languages, the real shop views, photographs, fonts, editor, artwork exports and quote calculations. A QR leads to the public site, so a phone scanning it still needs internet. Keep the saved change file if you move computers or use private browsing.

For the full set, extract **output/Nawla-pitch.zip** and start with **Start.html**. The private guide links to the offline store, live pages, PDF and six campaign images. Use `bun run kit` to recreate it after installing the [optional print tools](docs/operations.md). The zip and meeting directory stay local.

To switch editions quickly, choose **استيراد** or **Import** in the studio and select a file from the extracted **drafts** folder. [Dar Rumman](examples/dar-rumman.json) opens in the print room with retail pricing and no homewear. [Lemon House](examples/lemon-house.json) leads with wholesale reordering, adds F-07 and raises the original fabric rates by 10%. Both are sample exports from the actual studio. **Reset** returns to Nawla. Save your own changes first.

## Run locally

Use Bun 1.4.5 and Node 24 or newer. Bun builds the static files. Node runs the loopback server and Playwright. No project secrets or database are needed.

```sh
bun install --frozen-lockfile
bun run dev
```

Open [the local shop](http://127.0.0.1:4173/) or [the local studio](http://127.0.0.1:4173/studio/). Save a source, style, photo or catalog change and refresh the browser after the rebuild. The first run encodes the photographs. Later runs reuse the local image cache. To serve an existing build use `bun run start`.

## Make a release from an owner's changes

1. In the studio, review the comparison, then export the JSON. An export includes the current identity, active categories, opening view, selected print, unit-price overrides and any new fabric photos. Local orders, favourites, captions, delivery notes and costs are excluded.
2. Keep the file outside the public directory. Treat unpublished photos as private. Preview and validate with the commands below. The preview build replaces generated files on your machine only.
3. Review the rates and imagery with the owner. For an approved release, incorporate the reviewed file as `store.json`, regenerate the handout if wanted and run verification. The principal brand and catalog source are in [store.json](store.json) and [src/catalog.ts](src/catalog.ts).
4. Merge the reviewed change to `main`. [GitHub Actions](.github/workflows/storefront.yml) tests the site and order service, releases changed service code or prices before the website and compares the live responses with the verified files. See [release and recovery](docs/operations.md#github-actions) for controls and troubleshooting.

```sh
bun run build --kit ./nawla-changes.json
bun run audit:site --kit ./nawla-changes.json
bun run start
```

A plain `bun run build` restores the committed edition. The output folder `dist` is generated. A booklet for a different edition, photo set or public address is automatically excluded. A new approved edition needs its own price check and artwork.

## How it works

The generator expands bilingual print definitions into size variants, product and campaign pages, price sheets, search data, social cards and the browser preview. Preact renders complete HTML at build time. The customer pages use native links, forms, dialogs and a small browser script. They do not download the studio, QR library or Preact. The separate studio renders the same storefront components inside a resizable preview and uses the same order calculations.

| File | Change here |
| --- | --- |
| [src/catalog.ts](src/catalog.ts) | Product families, cloth widths, pack contents, bilingual descriptions, rates and print collections |
| [src/edition.ts](src/edition.ts) and [src/kit.ts](src/kit.ts) | Validate edits and imports, assemble the shop and map new photos |
| [src/order.ts](src/order.ts) | Recompute quantities and totals, group by code, size and mode, create the bilingual message |
| [src/routes.ts](src/routes.ts) and [src/view](src/view) | Page generation and all three storefront layouts |
| [src/client](src/client) | Search, favourites, quote list, validation and share links |
| [src/studio](src/studio) | Local changes, review, campaign canvas and operating costs |
| [scripts](scripts) | Build, responsive media, printable sheets, deployment and verification |
| [service](service/README.md) | Direct orders, status tracking, the staff inbox, assistant ratings and optional WhatsApp pairing |
| [photos](photos) and [photography brief](docs/photography.md) | Original sample masters and prompts for the built-in image generator |

The sizing model treats each price as a **unit price**. A wholesale line multiplies the full pack length or quantity by the number of rolls or packs and the wholesale unit rate. A retail line uses whole metres or single items. A saved line keeps the product code, size, mode and count. The current edition supplies its price on every page, so an imported total cannot override it.

## Verification

```sh
bun install --cwd service --frozen-lockfile --ignore-scripts
bunx playwright install chromium firefox webkit
bun run check
bun run test
bun run rehearse
bun run verify
```

The rehearsal compiles an alternate identity, opening view, uploaded fabric and rate change. It restores the default in a final step. The full verification command checks types, unit rules, generated links, customer and studio journeys, accessibility, PDF printing, PNG dimensions, QR targets, offline operation and cold mobile loads. The detailed scenario tests exercise this demonstration collection. If you replace its codes, prices or featured prints, update the example expectations alongside the approved changes.

Use [performance notes](docs/performance.md) for the network profile and results. The [field research](docs/field-research.md) and [design context](docs/context.md) explain the sample collection. See [security and privacy](SECURITY.md) for the data handled by this demo and the checks to run before a release. Local deployment settings, working drafts and test artifacts stay outside Git and the deployed site.
