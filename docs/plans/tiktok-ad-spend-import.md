# Plan: TikTok ad spend in the admin dashboard

**Goal:** the admin Analytics page shows, per TikTok campaign, what we spent
and what it brought back: spend, clicks, paid bookings, revenue, **cost per
booking** and **return on ad spend (ROAS)**.

Status: proposal (21 Dec 2026). Nothing built yet.

## What we have, and the gap

- **Bookings and revenue per campaign** are already in the database
  (`conversion_attribution`, read by `GET /admin/analytics/attribution`),
  grouped by the `utm_campaign` text on the ad link.
- **Spend** is only inside TikTok. TikTok reports it per **campaign ID**,
  not per our `utm_campaign` text.
- **The join key is the gap.** Free-text `utm_campaign` values drift (typos,
  renamed campaigns), so the plan puts TikTok's campaign ID on every ad click
  and joins on that.

## Before any code (Park Vega to do)

1. **TikTok for Business developer account** → create an app for the
   Marketing API with read access to reporting. TikTok reviews the app; this
   can take days to weeks, so start first.
2. **Authorise the Park Vega ad account** for the app. This gives an
   **access token** and the **advertiser ID**. Both go into the API's env,
   never the website.
3. **Ad account currency**: check it in TikTok Ads Manager (NGN or USD). See
   decision 1.
4. **Paste TikTok's docs** for the reporting endpoint ("Reporting →
   Synchronous report" / `report/integrated/get`) and for "URL parameters /
   dynamic macros". Their portal does not load outside a normal browser.
   The endpoint and macro names below are from memory and get checked
   against those pages before building.

## Build steps

### 1. Campaign ID on every TikTok click (website + API)

- **TikTok Ads Manager**, every ad's URL parameters:
  `utm_source=tiktok&utm_medium=paid_social&utm_campaign=__CAMPAIGN_NAME__&utm_id=__CAMPAIGN_ID__`
  (TikTok fills the `__…__` macros on each click).
- **Website** (`src/lib/analytics/attribution.ts`): also read `utm_id`, and
  keep the paid ad's campaign ID with **either** analytics or advertising
  consent. Today campaign data needs analytics consent, so a visitor who
  allows only advertising (which is what TikTok measurement asks for) would
  be invisible to this report.
- **API**: `ad_campaign_id` and `ad_platform` columns on
  `conversion_attribution`, a DTO field, and a migration.
- Only clicks after this ships carry the ID. Older bookings fall back to
  matching `utm_campaign` against the campaign name, labelled as such.

### 2. Store daily spend (API)

New table `ad_spend_daily`, one row per platform, campaign and day:

| column | notes |
| --- | --- |
| `platform` | `tiktok` (room for `meta`, `google` later) |
| `advertiser_id`, `campaign_id`, `campaign_name` | from TikTok |
| `stat_date` | the park day (WAT) |
| `spend`, `currency` | as TikTok reports it |
| `impressions`, `clicks` | |
| `platform_purchases`, `platform_purchase_value` | TikTok's own count of our Events API `Purchase` events |
| `fetched_at` | |

Unique on (`platform`, `campaign_id`, `stat_date`), so a re-sync updates
rows rather than duplicating them. Only aggregate numbers are stored; no
visitor data comes back from TikTok.

### 3. Sync job (API)

- `TiktokAdsSyncService` calls TikTok's reporting endpoint (campaign level,
  by day) and upserts `ad_spend_daily`.
- A scheduler, like `ConversionEventsScheduler`, runs every 6 hours and
  re-fetches the **last 7 days**, because TikTok revises recent figures.
- A one-off backfill for a date range (for example the last 90 days).
- `POST /admin/analytics/ad-spend/sync` for a "Refresh now" button.
- The last success time and last error are kept (key-value module) so the
  dashboard can say "Updated 2 hours ago" or show that the sync is failing.
- API env: `TIKTOK_ADS_ACCESS_TOKEN`, `TIKTOK_ADVERTISER_ID`. Empty means no
  sync and the card shows how to connect.

### 4. Report endpoint (API)

`GET /admin/analytics/ad-performance?from&to` returns, per campaign and in
total:

- spend, impressions, clicks, cost per click;
- **our** paid bookings and verified revenue for clicks on that campaign
  (join on `ad_campaign_id`, falling back to the name);
- cost per booking (spend ÷ our bookings) and ROAS (our revenue ÷ spend);
- TikTok's reported purchases and value, side by side;
- the share of bookings we could trace, as on the attribution card.

Plus a daily series of spend against revenue for a chart. Added to the
existing CSV/PDF export.

### 5. Dashboard card (admin)

An "Ad performance (TikTok)" card on `/admin/analytics`, next to "Where
bookings come from":

- a campaign table: spend, clicks, bookings, revenue, cost per booking, ROAS;
- a spend vs revenue chart;
- an **Estimate** badge and a note explaining both conversion counts;
- "Updated … ago" with a Refresh button, or connection steps if not set up.

### 6. Tests and docs

Unit tests for the TikTok client (with fixture responses taken from the
pasted docs), the upsert, the report join (ID and name fallback, no-spend
and no-booking campaigns, currency) and the DTO. A new section in
`docs/analytics-setup.md`.

## Decisions needed

1. **Currency**, if the ad account is in USD: (a) a rate an admin sets in
   settings (simple, can go stale), (b) a daily rate from an exchange-rate
   service (accurate, one more integration), or (c) show spend in USD and
   leave ROAS blank. **Decided (21 Dec 2026): (a), a rate an admin sets.**
   If the account is in USD, the dashboard converts spend to NGN with the
   rate saved in admin settings, shows the rate and when it was last
   changed next to the figures, and keeps the original USD amounts stored.
2. **Which bookings count as the headline?** Ours are verified money but
   only cover visitors who allowed tracking, so they **undercount** (cost
   per booking looks worse than it is). TikTok's are broader but modelled by
   TikTok. Suggested: headline ours, show TikTok's next to them, and never
   add the two together.

## Risks

- **TikTok app approval** sets the start date; everything else waits on it.
- The access token can be revoked from TikTok's side. The sync then records
  the error and the card says so.
- Consent: with low consent rates, per-campaign numbers get small and noisy.
  Read them over weeks, not days.

## Rough size

About 2–3 days of build across the three projects (website 0.5, API 1.5,
admin 0.5–1), after TikTok approves the app. Meta and Google Ads can reuse
the same table and card later.
