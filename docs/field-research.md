# From a shared print to a wholesale quote

Fictional Damascus showroom · Public sources checked 27 December 2026

## What to borrow

| Observed on the seller’s site | Decision for the pitch |
| --- | --- |
| [Soula Fashion near Damascus](https://soula.fashion/distributors/) offers a wholesale WhatsApp link beside distributor signup. Its [winter 2026 pyjamas](https://soula.fashion/product/بجامة-فرو-جاكار/) show code 262103, colour and size. | Show **بيع بالجملة** and the code. Skip signup for quotes. |
| [Dantel in Idlib](https://dantel-syria.com/product/7f39a164-3a77-474c-97ef-1636f7161f92) separates prints like navy hearts from sizes M–XXL. [BeDream’s sheets](https://bedream-sy.com/shop/بياضات/شراشف-فرشات/) list centimetres beside WhatsApp sizing help. | Label swatches by motif and colour in Arabic. Use garment sizes or sheet dimensions. |
| [Spoonflower’s scale demonstration](https://support.spoonflower.com/hc/en-us/articles/360054864731-Visualizing-Size-and-Scale-of-Designs) (24 June 2026) shows one print across three fabric sizes. | Show the print close up and on the whole garment or bed. |
| [Cottonpolis in Türkiye](https://cottonpolis.com/products/wholesale-flowering-patterned-duvet-cover-and-sets-premium-series-100-turkish-cotton-bedding-sets-by-cottonpolis) requests codes and quantities by email. [Maximum Trade’s printed set](https://maximumtrade.com/ro-en/category/bed-linen/single-bed-linen-set-with-fitted-sheet-7030-polycotton-3-color-print-bmg-t-duv-15) lists 12 sets per carton and a five-carton minimum. | Prepare one editable quote list. Separate pack size from minimum order. Avoid copying supplier terms. |

## The marketing link

[TikTok’s April 2026 guidance](https://ads.tiktok.com/resources/help/article/tiktok-ads-policy-ad-format-and-functionality) calls for mobile pages matching the ad. Open the featured print with **اطلب عرض سعر عبر واتساب** in view.

For [WhatsApp previews](https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews), put Open Graph tags in the HTML head within the first 300 KB. Include an Arabic title and description, a clean canonical URL and an absolute image URL. Keep the image under 600 KB for WhatsApp. An original [1080 px square also suits Facebook ads](https://developers.facebook.com/documentation/sharing/best-practices). Check the preview in an unsent draft. It may be absent.

[Load the main image eagerly in HTML](https://web.dev/articles/optimize-lcp) and defer offscreen photos. [Throttle the connection and empty the cache](https://developer.chrome.com/docs/devtools/network/) before opening the link. Change prints and check the draft’s code, size and quantity. For real visits, [Google recommends](https://web.dev/articles/vitals) LCP ≤ 2.5 s, INP ≤ 200 ms and CLS ≤ 0.1 at the 75th percentile per device class.

## The WhatsApp handoff

[Click to chat](https://faq.whatsapp.com/5913398998672934) opens a draft for an active account using `https://wa.me/<international-digits>?text=<URL-encoded-draft>`. The buyer presses Send. Track taps as attempts. Show the draft and offer **نسخ الطلب** if WhatsApp fails to open.

> مرحبا، ممكن سعر الجملة والتوفّر لـ ١٢ طقم شراشف، نقشة ياسمين أزرق (SH-07)، قياس ١٦٠ × ٢٠٠ سم؟ وقدّيش الشحن لحلب؟

[Cloud API automation](https://developers.facebook.com/documentation/business-messaging/whatsapp/about-the-platform) is separate. Under the [Business Messaging Policy](https://business.whatsapp.com/policy) (1 January 2026), each customer message opens or resets a 24-hour window for free-form Platform replies. Automation needs a clear path to human help. Initiating contact requires opt-in. Use an approved template for every business-initiated conversation and any reply outside the window.

## Unknowns before launch

Confirm pack contents, mixed-print rules, minimums, stock, shipping and the shop’s active number. Check [Cloud API number eligibility and registration](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers) and [country restrictions under error 130497](https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes) for the actual business and recipients. The shop’s eligibility in Syria and likely conversion rate remain unknown.
