# Cold visits to the Nawla showroom

Measured on 27 December 2026 against the [Nawla demo](https://nawla.up.railway.app/). The storefront used 172.7 KiB of compressed response bodies on a cold Arabic visit. The median time to the largest visible content was 1.34 seconds on the home page and 1.20 seconds on the Jasmine campaign. These are measurements from a controlled browser test. No customer visits were instrumented.

## On the public address

Each row includes five new browser contexts. Times are milliseconds from navigation. The three timing columns show medians. Body and request columns show the observed minimum and maximum when they differed. The last column reports the highest observed layout shift.

| Page | Body KiB | Requests | First byte | First paint¹ | LCP | LCP range | Max CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Arabic shop](https://nawla.up.railway.app/) | 172.7 | 14 | 332 | 1,012 | 1,344 | 1,200–4,268 | 0.002 |
| [Jasmine campaign](https://nawla.up.railway.app/c/jasmine/?via=post) | 147.2 | 6 | 309 | 948 | 1,204 | 1,188–1,220 | <0.001 |
| [Catalog](https://nawla.up.railway.app/catalog/) | 173.6 | 11 | 307 | 984 | 984 | 744–1,176 | <0.001 |
| [Quick order](https://nawla.up.railway.app/order/) | 144.0 | 12 | 324 | 968 | 968 | 852–1,148 | <0.001 |
| [English shop](https://nawla.up.railway.app/en/) | 167.9 | 14 | 332 | 864 | 1,396 | 1,132–1,436 | 0.001 |

¹ First contentful paint. LCP measures when the largest visible image or block of text appeared. CLS is a unitless measure of unexpected movement. Here the script sums shifts without recent user input during a short initial visit. The full interaction and lifecycle metrics of a real visitor may differ.

One home-page visit took 4,268 ms to reach LCP, including 3,164 ms before the first response byte. The other four home-page visits reached LCP in 1,200–1,456 ms. The outlier is included. This run cannot isolate the cause of the initial delay. The [offline presentation](../README.md#the-meeting) is available if the meeting connection is slow.

## What the visitor receives

The Arabic home page transferred 176,841 encoded body bytes. This includes 75,200 bytes of fonts, 76,394 bytes of images, 9,519 bytes of CSS, 9,963 bytes of JavaScript and 5,765 bytes of HTML. The browser reported 181,041 transfer bytes including its estimate for headers. Network handshakes and packet overhead are outside that count.

Every public page arrives as HTML with links and text. Initial prices are rendered at build time. The hero is discoverable in the first response. The browser selects a responsive AVIF or WebP, with a different composition on narrow screens. Later product cards load as they approach the viewport. The shop does not download the studio code, QR generator, campaign exporter or price PDF on entry. Content-addressed assets can be reused on subsequent pages.

One earlier cold test exposed a shift of 0.111 on the order page. The fallback font fit the two actions beside the heading. The Arabic font pushed them below it. A stable mobile grid now reserves a row for those actions. The regression test delays the script and fonts independently and compares the first product row’s position and height at each stage. The loading budgets were kept intact.

## Repeat the test

* Playwright Chromium 159.0.8154.6, viewport 390 × 844 CSS pixels, device scale 2, touch and mobile emulation. No CPU slowdown.
* Chrome DevTools Protocol network settings use a 1.6 Mbit/s download, 750 kbit/s upload and 100 ms latency. The live test also traverses the actual network. Each navigation starts with a new browser context, disabled HTTP cache and blocked service workers. The upstream CDN may be warm.
* Measurements end after fonts load and network traffic settles, before scrolling or opening a dialog. Body size is the sum of encoded response sizes reported by Navigation Timing and Resource Timing. A KiB is 1,024 bytes. Prices, offers and photos shown are examples.
* The script fails on page errors, outside network requests, missing metrics, more than 14 KiB of JavaScript or layout shift above 0.10. Body ceilings in KiB are 210 for either home page, 255 for the campaign, 275 for the catalog and 200 for quick order.
* A separate three-run loopback check used the same profile to isolate the build. Its median LCP on the Arabic home page was 1,104 ms. Use the public results when discussing the live site.

```powershell
bun run build
bun run measure
$env:SHOP_URL = 'https://nawla.up.railway.app'
$env:RUNS = '5'
try { bun run measure } finally {
    Remove-Item -LiteralPath Env:SHOP_URL
    Remove-Item -LiteralPath Env:RUNS
}
```

See [the measurement script](../scripts/measure.ts) and the [recorded sample values](cold-visits.json). Detailed resource breakdowns are regenerated in `artifacts/local-performance.json` and `artifacts/live-performance.json`. Check the shop on the buyer's actual handset and network before making a speed commitment. [Google's Web Vitals guidance](https://web.dev/articles/vitals) describes the field data needed to assess real visits.
