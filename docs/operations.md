# Operating the Nawla showroom

The [public website](https://nawla.up.railway.app/) has a sample catalog and live order submission. Use the [studio](https://nawla.up.railway.app/studio/) or its offline file for rehearsals. Both edit a private copy in the current browser and offer only a draft inquiry. The studio has no publishing credentials.

## How to change a collection

| Who | Action | Check before handing over |
| --- | --- | --- |
| Owner | Decide how to sell the item. In the studio change a unit price, change a category by a percentage, or add a new roll. | Check both rates after rounding, usable width, metres per roll, pieces per pack, permitted cuts and image rights. |
| Content lead | Pick a home page. Review both languages and the actual campaign view on a phone. | Ask a buyer to identify a matching fabric and sheet, and confirm the draft labels. Save the change report for review. |
| Developer | Export the JSON, validate it, inspect the difference from the current edition and rebuild. | Share the reviewed preview privately with the owner. Merge approved changes to publish. |
| Seller | Review the released product, price list and QR destination. | Replace stale price-bearing artwork. Verify availability, batch, delivery charges and payment terms before confirming a real sale. |

A demo edit takes effect in the preview, order calculator and campaign artwork immediately. It needs one reviewed release to reach all visitors. A change to the catalog model also updates the generated bilingual pages, including every individual size. There is no separate mobile catalog to maintain.

The pricing panel applies its percentage to current values, including earlier edits. The change report shows each affected size. Undo returns to the preceding edit. Export an important draft before resetting, reloading or switching devices. Use a single editor tab and compare the export with the latest approved version before applying it. Two people editing separate copies need someone to reconcile their changes.

### Two changes to rehearse with the owner

The studio produced both of these files. Open **Import** and select either one. Compare the result in the phone preview, open the change report, then reset before the next demonstration. A team member can use the same file with the build commands below.

| What the owner asks for | What changes together | One local rebuild |
| --- | --- | ---: |
| “Lead with matching pieces for the home.” | [Dar Rumman](../examples/dar-rumman.json) opens the pomegranate print room, uses retail prices and hides homewear. | 1.48 s |
| “My regular buyers order by code. Can we add lemon and raise fabric prices?” | [Lemon House](../examples/lemon-house.json) opens quick order, adds F-07 and raises the rates for the 12 existing combinations of fabric and width by 10%, rounding each unit price. | 1.77 s |

These are individual local timings from the pitch rehearsal with the image cache populated. The first build with an empty image cache took 48 seconds on the same machine. Neither timing includes content preparation, human review, production upload or publishing. A new photo can take extra time to process. Both edited catalogs passed their link checks and excluded the earlier price book.

### Preview a handoff

The root configuration is [store.json](../store.json). Base products and rules live in [the catalog](../src/catalog.ts). An owner export can include photographs. Review it privately and keep the original out of version control until the approved public edition is ready.

```powershell
bun install --frozen-lockfile
bun run build --kit ./.cache/owner-review.json
bun run audit:site --kit ./.cache/owner-review.json
bun run start
```

Open the loopback address that the server prints. Inspect both languages, then stop it before Playwright starts its own server. Run `bun run build` to return to the checked-in edition. Running `bun run rehearse` creates a temporary example of this procedure with a different brand, an uploaded fabric, hidden homewear, new prices and a different front page. It restores the default build on exit.

## GitHub Actions

[Storefront CI/CD](https://github.com/NasoohOlabi/loom-showroom/actions/workflows/storefront.yml) starts immediately for pull requests into `main` and every push to `main`, including merges. Pull requests run without production credentials. Successful pushes publish automatically.

1. **Verify storefront** installs both frozen Bun lockfiles, checks high and critical dependency advisories, audits the Rust worker lockfile and exercises the release script against simulated targets. It type-checks and builds the bilingual shop once and derives the service catalog from that same build. Unit and browser tests cover ordering, private tracking, chat ratings, human takeover and studio workflows. Tests use disposable databases and simulated providers. Five cold mobile loads must stay within the transfer and layout budgets.
2. **Verify the service**. A digest covers the packaged server code, dependency locks, Rust worker, Dockerfile and public catalog. The packager uses the same line endings on Windows and Linux. Gitleaks checks tracked files and both release artifacts for exposed credentials. When the digest differs from the live service, the job builds its container and tests a temporary order with networking disabled. The two artifacts contain only the website and the isolated service build context.
3. **Deploy and verify Railway** runs in the GitHub `production` environment. It checks both artifact digests, the pinned CLI checksum, the current `main` revision, both service domains and the existing `/data` mount. Uploads run one at a time. Changed service code and prices deploy first. The job checks the exact Railway deployment ID and its live release header before publishing the Website. A storefront-only change leaves the running order service alone.
4. **Review the result**. Open the run summary and [production history](https://github.com/NasoohOlabi/loom-showroom/deployments/production). The job compares all public files, including the admin redirect and a missing page. Read-only API checks cover release identity, admin assets, the sign-in requirement, security headers and the storefront origin. Live checks never create an order or send a message. The storefront rechecks its release marker when a tab becomes visible and every 30 seconds. Updates wait while a dialog is open or a form field has focus.

### Controls and recovery

- **Run workflow** defaults to verification only. Select `main` and enable **Deploy the current main commit** to rebuild, verify and publish that commit. Release artifacts and live audits remain available for seven days. Failed browser runs retain diagnostics for three days.
- To pause new releases, set the Actions repository variable `NAWLA_DEPLOYS_PAUSED` to `true`. Wait for any active upload to finish. Remove the variable to resume publication, then use **Run workflow** for a missed release.
- If a release fails, inspect the first failed step and compare Railway’s active deployment IDs with the intended GitHub run. A service release can succeed before a Website failure. A failed live audit can mean a new release is already serving. Retry the current commit after fixing transport issues. A superseded commit cannot deploy.
- To roll back, pause publishing, restore the previous matching release of each affected service in Railway and verify the site. Keep the existing volume attached. Reverting code must preserve purchases and WhatsApp device data. Revert the bad change in Git, merge the correction and resume publication. Keep the Railway GitHub source disconnected to avoid duplicate deployments.
- The GitHub `production` environment accepts only the `main` branch. Its secrets are `RAILWAY_PROJECT_ID`, `RAILWAY_SERVICE_ID` for the Website, `RAILWAY_CHAT_SERVICE_ID` for the API, and `RAILWAY_TOKEN`. Use a [Railway project token](https://docs.railway.com/cli/deploying) scoped to production. Rotate it by replacing the token in this environment, verifying a release and revoking the old token. Admin, AI and messaging credentials remain in Railway.

## Manual release fallback

This fallback publishes just the static website. Use the complete pipeline for price, catalog or service changes so the website and order service agree.

Use Bun 1.4.5, Node 24 and a signed-in Railway CLI account with access to a dedicated Railway Website. PowerShell commands below run from the project root. For a first deployment, create the ignored `.local` folder, copy [the configuration template](../examples/railway.example.json) to `.local/railway.json` and fill in the workspace name and ID, project name and ID, Website service ID and assigned service domain. Use the bare host without `https://` or a trailing slash. Keep account tokens outside the file.

The script pins the CLI version and checks both names and IDs, the production environment and the live service domain before uploading. It stops if the local configuration is missing or the account points elsewhere. For a different domain, also set `SITE_ORIGIN` to its HTTPS URL when building the handout and reviewing the campaign links. The sample links in this repository point to the public Nawla demo.

1. Incorporate the reviewed settings in `store.json`. Inspect the Git diff. If sample codes or expected numbers change, update the checks, pitch notes and example campaign accordingly. Check the last good release is identifiable.
2. Install browsers once with `bunx playwright install chromium firefox webkit`. Build the meeting kit if the printed prices, photos or address changed. Instructions follow below. A regular deploy does not need Python.
3. Run the tests and a dry run. Verify the print file is present if this edition is meant to include it.
4. Pause automatic uploads before using the second block. It uploads only `dist` as a Railway Website. Restore automatic publishing after confirming the source in Git matches the intended release.

```powershell
bun install --cwd service --frozen-lockfile --ignore-scripts
bun run verify
.\scripts\deploy.ps1
Test-Path -LiteralPath dist/Nawla-prices.pdf
```

```powershell
.\scripts\deploy.ps1 -Deploy -Message 'Publish approved collection'
```

The deployment script waits up to two minutes for the public home page and studio to match the build. The public check then fetches each published document and asset, plus a deliberate missing route. It compares response bytes with the local files, checks HTTP status, content types, cache policy, compression and security headers. A successful deployment signal can precede the new release at your network edge. If the previous edition is still being served, check the domain and latest deployment in Railway and repeat the comparison with `bun run audit:live` after it switches. Investigate any remaining differences before sharing links or artwork.

Use the actual public site for a final browser check. The tests use isolated browser contexts and local clipboard substitutes. They never send WhatsApp messages.

```powershell
$env:SHOP_URL = 'https://nawla.up.railway.app'
try {
    bun run e2e
    bun run measure
} finally {
    Remove-Item -LiteralPath Env:SHOP_URL
}
```

If a released price or journey is wrong, pause the related promotion. In the Website service open **Deployments**, choose the last verified release and use **Rollback**. Compare it with the matching Git revision before resuming the promotion. Restore its handout and check any QR links already printed. See [Railway's instructions for static releases](https://docs.railway.com/websites#zero-purge-deploys-and-instant-rollbacks).

## Rebuild the meeting material

The checked-in price book is ready to use. To regenerate it, install the optional print dependencies in an isolated Python environment. The original build used Python 3.13. Leave the environment outside the tracked sources.

```powershell
python -m venv .cache/print-tools
.\.cache\print-tools\Scripts\Activate.ps1
python -m pip install -r requirements-meeting.txt
bunx playwright install chromium
bun run kit
```

This runs the static build, produces the price book and campaign examples, builds again to attach the new price book, then assembles the guide and archive. It checks every printed item code, page link and the post and counter QR destinations. Inspect the PDF and both languages of all campaign artwork after changes. `bun run pack` alone reuses existing artwork and requires a matching PDF. The package is specific to this sample meeting. Revise the examples in the [Arabic guide](pitch-ar.md), [campaign plan](campaign.md) and [launcher](../scripts/guide.tsx) before using different merchandise or quoting different figures.

| Local result | Use |
| --- | --- |
| `meeting/Start.html` | Read the Arabic walkthrough. Open the live or offline journeys. Scan the Jasmine QR with a connected phone. |
| `meeting/Nawla.html` | Standalone showroom, editor, artwork exports and calculator. Open directly in a modern desktop browser without a connection. |
| `meeting/campaign/` | Three sample placements in two languages, with captions and matching public links. |
| `meeting/drafts/` | Two fictional editions exported from the studio. Import either JSON into the preview and review what changed. |
| `output/pdf/` | Bilingual price book and a release fingerprint. Keep the two files together in Git. |
| `output/Nawla-pitch.zip` | Copy to the presentation computer, extract the archive and open `Start.html`. Use the full folder so the links work. |

The build skips an older PDF when the catalog, imagery or origin fingerprint changes or the file digest differs. This avoids publishing an outdated price list. The optional handout and generated photos are the only meeting assets needed by the storefront. Internal context, source files, notes and the archive stay outside `dist`.

## Keep the running cost legible

[Railway Websites](https://docs.railway.com/websites#limits-and-pricing) currently serves static sites without an always-on server or metered static requests and bandwidth. [Workspace subscriptions](https://docs.railway.com/pricing) are separate. Check the actual account and terms before making a commercial promise. Budget separately for the order service container, its persistent storage, model usage and any messaging fees. A custom domain, staff time, artwork and promotion can also affect the cost.

Use the [cost calculator](https://nawla.up.railway.app/en/studio/#cost) with the owner's numbers in USD. Monthly cost before ads equals the annual domain fee divided by twelve, plus the monthly workspace allocation and support. Add planned monthly advertising for the combined monthly budget. The annual view covers twelve months at those inputs. Development, new photography, taxes, fulfilment and any future payment, messaging or inventory integration are outside this estimate. A zero estimate assumes the included address, no allocated subscription and no other expenses entered.

## What stays on the device

The public site saves the selected buying mode, favourites and line items in browser storage when available. It recalculates rates from the current catalog. The current campaign reference belongs to the tab. Copying a draft puts its text on the device clipboard. **Place order** submits the name, phone, city, delivery note and order lines to the separate order service. Opening the shopping assistant or checking out creates a random browser key for chat history and last-order lookup. The server stores its hash. Clear site data before sharing a device. Staff can review chat history and ratings. Keep real customer information out of rehearsals, issue reports and CI logs.

The preview uses a separate storage namespace. A local upload can appear in the exported JSON and in the published files if an operator later accepts it. The studio, both price tiers and all published product data are public. The no-index directive discourages indexing and provides no access control. If a merchant requires private pricing, authenticated buyers, live stock or a different WhatsApp account, scope and approve those changes before taking real orders.
