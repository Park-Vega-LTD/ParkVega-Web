# Analytics setup (GTM, GA4, Google Ads, TikTok, Meta, Clarity, Search Console, consent)

The site loads nothing third-party until a visitor accepts the cookie banner.
After that it loads Google Tag Manager (analytics or advertising allowed),
Microsoft Clarity (analytics allowed, public pages only) and the TikTok and
Meta (Facebook) Pixels (advertising allowed, public pages only). The code lives in
`src/components/analytics/` and `src/lib/analytics/`.

## What the site pushes to the dataLayer

| When | dataLayer entry |
| --- | --- |
| Every page load, before anything else | `gtag('consent','default', all optional = denied)`, then `consent update` from the `pv_consent` cookie if the visitor already chose; `gtag('set', {page_location, page_referrer, page_path})` with redacted values |
| Every route (first page included) | `{ event: "pv_page_view", page_location, page_path, page_referrer, page_title }` |
| Visitor saves a choice | `gtag('consent','update', …)` and `{ event: "pv_consent_update", consent_analytics, consent_marketing }` |

`page_location` and `page_referrer` are already redacted: `/booking/<code>`
becomes `/booking/[code]`, `/ticket/<code>` becomes `/ticket/[code]`, and every
query parameter except `utm_*`, `gclid`, `gbraid`, `wbraid`, `fbclid`,
`msclkid`, `ttclid` is dropped (the payment gateway appends `tx_ref` and
`transaction_id` on its way back). **GA4 must use these values, never the raw
URL.** The settings below make sure of that.

## Google Tag Manager container (web)

Variables (Data Layer Variable, version 2):

- `DLV - page_location` → `page_location`
- `DLV - page_referrer` → `page_referrer`
- `DLV - page_title` → `page_title`

Trigger:

- `CE - pv_page_view`: Custom Event, event name `pv_page_view`.

Tags:

1. **Google tag** (GA4 measurement ID `G-…`)
   - Configuration parameters: `send_page_view` = `false`,
     `page_location` = `{{DLV - page_location}}`,
     `page_referrer` = `{{DLV - page_referrer}}`.
   - Trigger: Initialization - All Pages.
   - Consent settings: require `analytics_storage`.
2. **GA4 Event – page_view**
   - Measurement ID: same `G-…`. Event name `page_view`.
   - Event parameters: `page_location` = `{{DLV - page_location}}`,
     `page_referrer` = `{{DLV - page_referrer}}`, `page_title` = `{{DLV - page_title}}`.
   - Trigger: `CE - pv_page_view`.
   - Consent settings: require `analytics_storage`.

Container settings: leave Consent Overview on; do **not** add the GTM
`<noscript>` iframe (nothing may load without consent).

Do not add Clarity or any other tag that reads the raw URL to this container;
Clarity is loaded by the site itself so it can be kept off private pages.

## Events (Phase 2)

The site pushes these custom events (`src/lib/analytics/events.ts`). Nothing
is pushed without consent, and no event carries a name, phone, email or
booking code. Ecommerce events carry GA4's standard `ecommerce` object;
every other parameter is under `pv`.

| Event | When | Parameters (`pv.*` unless noted) |
| --- | --- | --- |
| `view_item_list` | Ticket options load for a date | `ecommerce.items`, `item_list_id`, `item_list_name`, `visit_date` |
| `select_visit_date` | Date step → Continue | `visit_date`, `lead_time_days`, `visit_weekday` |
| `add_to_cart` | Ticket step → Continue | `ecommerce.{value,currency,items}`, `visit_date`, `ticket_count` |
| `begin_checkout` | Checkout step shown | same as `add_to_cart` |
| `add_payment_info` | Booking created, about to go to the gateway | `ecommerce.*`, `visit_date`, `payment_type` |
| `checkout_error` | Booking or payment start failed | `step` |
| `payment_return_view` | Back from the gateway on `/booking/[code]` | `payment_status` (paid, pending, failed, other) |
| `generate_lead` | Birthday / school / corporate enquiry sent | `lead_type`, `method` (form, whatsapp_fallback) |
| `contact_whatsapp`, `contact_phone`, `contact_email` | Any WhatsApp / tel / mailto link | `link_placement` (header, footer, floating, content) |
| `get_directions` | Any Google Maps link | `link_placement`, `origin_city` |
| `food_order_placed` | Food order accepted | `value`, `item_count`, `payment_mode` |

**GA4's `purchase` and `refund` are sent by the API** (GA4 Measurement
Protocol, after the payment provider confirms the money; see "Server-side
purchase events" below).

The browser also pushes **`purchase`** for ad conversion tags. It fires once,
on `/booking/[code]`, when the visitor is back from the gateway and the booking
shows as **paid**, never on the Pay button. Each booking is remembered in
`localStorage` (`pv_purchase_sent:<booking id>`) and the gateway parameters are
removed from the address, so a refresh, a second tab or reopening the
confirmation link never sends it again. Parameters: `ecommerce.{transaction_id
(booking id), value, currency, items}`, `pv.visit_date`.

- Trigger any purchase/conversion tag on Custom Event `purchase`, **not** on
  `add_payment_info` or a click on the Pay button.
- Keep `purchase` out of the `CE - pv events` regex below and out of every
  GA4 tag: GA4 already gets it from the API and would count it twice.

GTM setup for these:

1. Data Layer Variables (version 2) for each `pv.*` parameter you want in GA4:
   `pv.visit_date`, `pv.lead_time_days`, `pv.visit_weekday`, `pv.ticket_count`,
   `pv.item_list_id`, `pv.item_list_name`, `pv.payment_type`, `pv.step`,
   `pv.payment_status`, `pv.lead_type`, `pv.method`, `pv.link_placement`,
   `pv.origin_city`, `pv.value`, `pv.item_count`, `pv.payment_mode`.
2. Trigger `CE - pv events`: Custom Event, regex, event name
   `^(view_item_list|select_visit_date|add_to_cart|begin_checkout|add_payment_info|checkout_error|payment_return_view|generate_lead|contact_whatsapp|contact_phone|contact_email|get_directions|food_order_placed)$`.
3. Tag `GA4 Event – pv events`: Event name `{{Event}}`; Event parameters:
   one row per variable above (parameter name without `pv.`); More settings →
   Ecommerce → **Send ecommerce data** from the Data Layer. Trigger
   `CE - pv events`. Consent: require `analytics_storage`.
4. In GA4 (Admin → Custom definitions) register the parameters you want to
   report on as event-scoped custom dimensions/metrics: `lead_type`,
   `link_placement`, `visit_weekday`, `payment_status`, `origin_city`
   (dimensions); `lead_time_days`, `ticket_count` (metrics).
5. In GA4 (Admin → Key events) mark `purchase`, `generate_lead`,
   `contact_whatsapp` and `contact_phone` as key events.

## Server-side purchase events

The API (`park-vega-services`, `src/modules/analytics`) reports each
verified payment to GA4:

- When a booking is created, the site sends the visitor's consent and GA ids
  (`_ga` client id, `_ga_<stream>` session id) with it; nothing personal.
  Set `NEXT_PUBLIC_GA4_ID` so the right session cookie is read.
- When the provider confirms a payment (webhook, re-verified with the
  provider), a `purchase` row is written to `conversion_dispatches` in the
  same transaction, then sent with `transaction_id` = booking code, value,
  items, `visit_date` and `lead_time_days`. A refund approval sends `refund`.
- Visitors who did not allow analytics are never sent (`skipped_no_consent`).
- A repeated webhook can't send twice (unique key), unsent rows are retried
  every 5 minutes, and rows older than GA4's 72-hour limit are marked expired.
- API env: `GA4_MEASUREMENT_ID` (same G- id) and `GA4_API_SECRET` (GA4 Admin
  → Data streams → your stream → Measurement Protocol API secrets → Create).

## Campaign attribution (Phase 4)

`src/lib/analytics/attribution.ts` records how each visitor arrived and sends
it with every booking, enquiry and food order; the admin Analytics page shows
paid bookings, revenue and enquiries by channel ("Where bookings come from",
marked **Estimate**).

- **Tag every campaign link** with `utm_source`, `utm_medium` and
  `utm_campaign` (lower case, no spaces), e.g.
  `https://www.parkvegawaterpark.com/tickets?utm_source=facebook&utm_medium=paid_social&utm_campaign=dec-promo`.
  Use `utm_medium=whatsapp` for WhatsApp broadcasts, `email` for emails,
  `sms` for texts, `qr` for flyers.
- Untagged visits are worked out from ad click ids (`gclid`, `fbclid`,
  `msclkid`, `ttclid`) or the referring site (Google → organic search,
  Facebook → social, other sites → referral). No referrer = direct.
- **First touch** (`pv_ft`, 90 days) is the earliest visit we know of.
  **Last touch** (`pv_lt`, 30 days) is the latest campaign, ad click or
  referring site; a plain return visit or the return from the payment page
  never replaces it.
- Both cookies are written only after the visitor allows analytics, and are
  deleted if they withdraw. Before they choose, the landing is held in memory
  for that page only.
- The API recomputes the channel from source / medium / click id
  (`park-vega-services/src/modules/analytics/attribution.ts`), so every report
  groups the same way. Bookings without consent are shown as "Not tracked",
  never guessed.

## GA4 property

- Admin → Data streams → Web → Enhanced measurement: turn **off** "Page changes
  based on browser history events" (the site sends its own page views) and
  "Form interactions". Scrolls, outbound clicks, site search, video and file
  downloads may stay on.
- Admin → Data collection: leave Google signals **off**.
- Admin → Data retention: 14 months.
- Reporting time zone: (GMT+01:00) Lagos. Currency: Nigerian Naira (NGN).
- Admin → Data streams → Configure tag settings → List unwanted referrals:
  `checkout.flutterwave.com`, `checkout.paystack.com` (so the return from the
  payment page does not start a new session credited to the gateway).
- Link Search Console (Admin → Product links).

## Google Ads (the "Google pixel")

Park Vega advertises on Google, TikTok and Meta (see "TikTok Pixel" and
"Meta (Facebook) Pixel" below). Those two pixels are loaded by the site
itself; do not add either one to GTM.

1. Site env: set `NEXT_PUBLIC_GOOGLE_ADS_ID=AW-…` (Google Ads → Tools → Data
   manager → Google tag, or any conversion action's tag setup) and raise
   `NEXT_PUBLIC_CONSENT_VERSION` by one. The cookie banner then shows an
   "Advertising" choice, and GTM also loads for visitors who allow only that.
2. GTM container, two tags:
   - **Conversion Linker**. Trigger: Initialization - All Pages. Keeps the
     `gclid` from the ad click in a first-party `_gcl_*` cookie.
   - **Google tag** with tag id `AW-…` (Google Ads remarketing: builds
     "visited the site" audiences). Trigger: `CE - pv_page_view`.
     Configuration parameters: `page_location` = `{{DLV - page_location}}`,
     `page_referrer` = `{{DLV - page_referrer}}`.
   - Consent settings on both: require `ad_storage`. Visitors who did not
     allow advertising send nothing to Google Ads.
3. **Conversions come from GA4, not a browser tag.** Ticket purchases are
   only reported after Flutterwave confirms the money (see "Server-side
   purchase events"), so a browser conversion tag would count abandoned or
   failed payments. Instead:
   - Google Ads → Tools → Data manager → link the GA4 property.
   - Goals → Conversions → New → Import → Google Analytics 4 → choose
     `purchase` (primary, value from the event) and optionally
     `generate_lead` and `contact_whatsapp` (secondary).
   - Purchases that came from an ad click then show in Google Ads, with the
     ticket value, usually within a day.
4. Auto-tagging stays on in Google Ads (Admin → Account settings). The site
   already keeps `gclid`, `gbraid` and `wbraid` in redacted URLs and uses them
   for the "Where bookings come from" channel report.

## TikTok Pixel

The pixel is loaded by the site itself, not through GTM, so it can be kept off
private pages (TikTok reads the raw page URL).

1. Site env: set `NEXT_PUBLIC_TIKTOK_PIXEL_ID` (TikTok Events Manager → your
   pixel, "Park Vega Waterpark": `DCI7HMJC77UF5JHUQV0G`) and raise
   `NEXT_PUBLIC_CONSENT_VERSION` by one. The banner then shows the
   "Advertising" choice naming TikTok.
2. It loads only after the visitor allows advertising, sends a `page` view on
   every route, and never runs on `/booking`, `/ticket`, `/my-bookings`,
   `/my-day`, `/account`, `/login`, `/register` (moving into one reloads the
   page without it). Withdrawing advertising deletes `_ttp`,
   `_tt_enable_cookie` and `ttcsid*`.
3. **Do not paste TikTok's base code into GTM or the page head** as well: it
   would load without consent and count every page twice.
4. Purchases are sent by the API, not the pixel (see "TikTok purchases"
   below). The pixel never runs on `/booking`, so there is no browser
   purchase to de-duplicate against.
5. TikTok's `ttclid` is kept in redacted URLs and used for the
   "Where bookings come from" channel report, and (with advertising consent)
   in the `pv_ttclid` cookie for 28 days for purchase matching.

### TikTok purchases (server-side, Events API)

Ticket purchases reach TikTok only after Flutterwave confirms the money, from
the API (`park-vega-services`, `src/modules/analytics/tiktok-events-api.ts`),
through the same `conversion_dispatches` queue as GA4: one row per paid
booking, sent once, retried every 5 minutes, expired after 7 days.

- What the site sends with a booking, **only if the visitor allowed
  advertising**: the `_ttp` browser id, the `ttclid` from the ad click
  (`pv_ttclid`, 28 days) and the browser's user agent. No name, phone or
  email. The API drops them without advertising consent.
- What TikTok receives: a `Purchase` event with `event_id` = booking id (not
  the booking code), the amount paid in NGN, the ticket types and quantities,
  `page.url` = `<FRONTEND_URL>/tickets`, and the ids above. Bookings without
  advertising consent, or with neither a `ttclid` nor `_ttp`, are marked
  `skipped_no_consent`. Refunds are not sent to TikTok.
- API env: `TIKTOK_PIXEL_ID` (the same pixel code as
  `NEXT_PUBLIC_TIKTOK_PIXEL_ID`) and `TIKTOK_EVENTS_ACCESS_TOKEN` (TikTok
  Events Manager → the pixel → Settings → Events API → Generate access
  token). Leave either empty to send nothing. `ANALYTICS_SERVER_EVENTS_ENABLED=false`
  stops GA4, TikTok and Meta sends together.
- Testing: set `TIKTOK_TEST_EVENT_CODE` (Events Manager → the pixel → Test
  events) on a test API, make a paid booking after allowing advertising, and
  the `Purchase` shows under Test events. Remove the code afterwards.
- Run the API migration (`TiktokConversionIds`) and **deploy the API before
  the site**: the API rejects booking fields it does not know, so a site
  sending `ttp` / `ttclid` to an older API would fail checkout.
- In TikTok Ads Manager, optimise campaigns for the pixel's `Purchase` event.

## Meta (Facebook) Pixel

Same rules as the TikTok Pixel: loaded by the site, not GTM.

1. Site env: set `NEXT_PUBLIC_META_PIXEL_ID` (Meta Events Manager → Data
   sources → your pixel; the long number) and raise
   `NEXT_PUBLIC_CONSENT_VERSION` by one if it was not raised with TikTok.
2. It loads only after the visitor allows advertising and sends one
   `PageView` per route. Meta's own history tracking (`disablePushState`) and
   automatic button/form scanning (`autoConfig`) are off, so nothing is
   counted twice and nothing typed is read. Never on private pages; moving
   into one reloads the page without it. Withdrawing advertising deletes
   `_fbp` and `_fbc`.
3. Do not paste Meta's base code into GTM or the page head as well.
4. Purchases are sent by the API, not the pixel (see "Meta purchases" below).
5. `fbclid` is already kept in redacted URLs and used for the channel report.

### Meta purchases (server-side, Conversions API)

Works like "TikTok purchases" above: one `Purchase` per paid booking, sent by
the API (`src/modules/analytics/meta-conversions-api.ts`) after the payment is
confirmed, retried every 5 minutes, expired after 7 days. Covers Facebook and
Instagram adverts.

- What the site sends with a booking, **only if the visitor allowed
  advertising**: the `_fbp` and `_fbc` cookies and the browser's user agent. No
  name, phone or email. If there is no `_fbc`, the API builds it from the
  `fbclid` of the latest ad click when analytics is allowed too.
- What Meta receives: the booking id (not the booking code), the amount paid in
  NGN, ticket product ids and quantities, `<FRONTEND_URL>/tickets` as the page,
  and the ids above. Bookings without advertising consent, or with neither
  `_fbp` nor `_fbc`, are marked `skipped_no_consent`. Refunds are not sent.
- API env: `META_PIXEL_ID` (same number as `NEXT_PUBLIC_META_PIXEL_ID`) and
  `META_CAPI_ACCESS_TOKEN` (Events Manager → the pixel → Settings → Conversions
  API → Generate access token). Leave either empty to send nothing.
- Testing: set `META_TEST_EVENT_CODE` (Events Manager → Test events) on a test
  API, make a paid booking after allowing advertising, then remove the code.
- No new migration, but **deploy the API before the site**: an older API
  rejects bookings that carry `fbp` / `fbc`.

## Website traffic in the admin dashboard (Cloudflare + Search Console)

The admin Analytics page has a **Website traffic** card fed by a daily import
in the API (`park-vega-services`, `src/modules/analytics/site-traffic.service.ts`)
into the `site_traffic_daily` table. It runs 2 minutes after start-up, then
every 6 hours, and from the card's **Refresh now** button. Each source shows
when it last imported and, if the last run failed, Cloudflare's or Google's
own error message. These are traffic counts, kept apart from the verified
money figures.

### Cloudflare Web Analytics (visits, every visitor)

The site is proxied through Cloudflare, so Web Analytics needs no code on the
site: Cloudflare adds its beacon to each page and it reports to
`/cdn-cgi/rum` on our own domain. The beacon uses no cookies or browser
storage, so it counts every visitor without consent and is not part of the
cookie banner. Bots are excluded.

1. Cloudflare dashboard → Analytics & Logs → **Web Analytics** → add the
   site (automatic setup). Pick "Enable, excluding visitor data in the EU"
   only if needed; Nigerian visitors are counted either way.
2. **Site tag**: Web Analytics → the site → Manage site: the 32-character
   site tag (not the snippet's token, if they differ).
3. **API token**: My Profile → API Tokens → Create Token → Custom → Account →
   **Account Analytics → Read**, limited to the Park Vega account.
4. **Account ID**: the account's overview page (32 characters).
5. API env: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`,
   `CLOUDFLARE_WEB_ANALYTICS_SITE_TAG`. Run the `SiteTrafficDaily` migration.

The first import reads the last 30 days, one day per query (WAT park days, so
they line up with bookings); later imports re-read the last 7. For each day
the top 50 pages, referring sites, countries and device types are kept.
Figures are sampled by Cloudflare on busy days (estimates, typically very
close).

**First run check:** the query field names (`rumPageloadEventsAdaptiveGroups`,
`sum { visits }`, `requestPath`, `refererHost`, `countryName`, `deviceType`,
filters `siteTag` and `bot`) are not in Cloudflare's published docs. If the
card shows a Cloudflare error naming a field, Cloudflare's GraphQL explorer
(dashboard → the account → Analytics → GraphQL API, or the GraphiQL link in
their docs) lists the right name, and it is a one-line change in
`cloudflare-web-analytics.ts`.

### Google Search Console (clicks from Google search)

1. Google Cloud console → a project → enable the **Google Search Console
   API** → IAM → Service accounts → create one → Keys → add a JSON key. Put
   the file on the API server.
2. Search Console → the Park Vega property → Settings → **Users and
   permissions** → Add user → the service account's email → **Restricted**.
3. API env: `GSC_SITE_URL` exactly as Search Console names the property
   (`sc-domain:parkvegawaterpark.com` for a domain property, or
   `https://www.parkvegawaterpark.com/` for a URL-prefix one) and
   `GSC_SERVICE_ACCOUNT_KEY_FILE` (the JSON key's path).

The first import reads about 16 months; later imports re-read the last 10
days, because Google's figures arrive 2–3 days late and are revised. Days are
Google's (Pacific time). Per day the total plus the top 50 searches and pages
are kept; the average position is weighted by impressions.

`TRAFFIC_SYNC_ENABLED=false` stops both imports.

## Microsoft Clarity

- Settings → Masking: **Strict**.
- Settings → Setup: no extra install; the project ID goes in
  `NEXT_PUBLIC_CLARITY_ID`.
- Clarity never runs on `/booking`, `/ticket`, `/my-bookings`, `/my-day`,
  `/account`, `/login`, `/register`. If a visitor moves into one of those in
  the same tab, the page reloads without Clarity.
- Microsoft's terms say Clarity should not be used on sites aimed at people
  under 18. Park Vega's site is aimed at parents, schools and adult visitors,
  but keep that in mind for any children's content.

## Search Console

Verify `parkvegawaterpark.com` as a **Domain property** with the DNS TXT record
Google gives you (covers www and all subdomains). Only if DNS is not possible,
use the HTML-tag method and put the token in `NEXT_PUBLIC_GSC_VERIFICATION`.
Then submit `https://www.parkvegawaterpark.com/sitemap.xml`.

## Consent

- Cookie `pv_consent` = `<version>|<analytics 0/1>|<advertising 0/1>|<unix seconds>`,
  first-party, 12 months, `SameSite=Lax`.
- "Reject all" and "Accept all" are equally prominent; "Cookie settings" in the
  footer reopens the choice. Withdrawing consent deletes `_ga*`, `_gid`,
  `_gat*`, `_clck`, `_clsk`, `pv_ft`, `pv_lt` (and `_gcl_*`, `_ttp`,
  `_tt_enable_cookie`, `ttcsid*`, `_fbp`, `_fbc` for advertising) and reloads the page.
- Raise `NEXT_PUBLIC_CONSENT_VERSION` to ask everyone again.
- The privacy policy is at `/privacy-policy`
  (`src/app/(public)/privacy-policy/page.tsx`); the banner and footer link to it.

## Checking it works

1. Open the site in a private window: no requests to `googletagmanager.com`,
   `google-analytics.com` or `clarity.ms` before choosing.
2. Reject all: still none.
3. Cookie settings → Accept analytics: GTM and Clarity load. In GTM Preview,
   `pv_page_view` fires with `page_location` redacted.
4. Open `/booking/ANYCODE?tx_ref=x`: GA4 DebugView shows
   `page_location = https://…/booking/[code]` with no query.

## Page speed: first response time (TTFB)

Cloudflare's Web Vitals report (Dec 2026) put the time to first byte at about
1.5 s for three in four visits. Measured from Nigeria on 21 Dec 2026:

| Path | Time to first byte |
| --- | --- |
| Through Cloudflare (today) | 0.77 – 1.24 s |
| Straight to Vercel | 0.57 – 0.78 s |
| Cloudflare's own test page, no Vercel | 0.68 s |

Both Cloudflare (free plan) and Vercel answer Nigerian visitors from London or
Paris, and each round trip there costs about 0.23 s. Most of the wait is that
distance, so no setting removes it. What helps is cutting round trips:

1. **Early Hints** (Cloudflare → Speed → Optimization → Content Optimization →
   Early Hints: on). The site sends `Link: <https://res.cloudinary.com>;
   rel=preconnect` (in `next.config.ts`); Cloudflare then replies with that hint
   at once, so the phone connects to Cloudinary, where the hero photo lives,
   while it waits for the page.
2. **HTTP/3** is already on. Also turn on **0-RTT Connection Resumption**
   (Speed → Optimization → Protocol Optimization), which saves a round trip for
   returning visitors.
3. **Vercel function region** (Vercel → Project → Settings → Functions →
   Region). It is the default, Washington DC (`iad1`). Cached pages don't use
   it, but booking, ticket and account pages, and page refreshes, call the API
   from there. Pick the Vercel region nearest the API server: on the server,
   `curl -s ipinfo.io` shows its country. For a server in Europe, choose
   London (`lhr1`) or Paris (`cdg1`).

Not recommended:

- **Caching pages at Cloudflare** ("Cache Everything"). Next.js sends different
  content for the same address (`Vary: rsc, …`) and Cloudflare ignores `Vary`,
  so visitors could be served raw page data. After a deploy it could also serve
  pages that point to files that no longer exist.
- **Turning off Cloudflare's proxy for `www`** would save about 0.2 s, but
  Early Hints and Cloudflare's protection would go, and Web Analytics would need
  the manual snippet, under a new site tag (update
  `CLOUDFLARE_WEB_ANALYTICS_SITE_TAG` on the API).
