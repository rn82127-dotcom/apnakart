# ApnaKart

Price comparison and deals for products **up to ₹999** across Flipkart, Shopsy, JioMart and Snapdeal.

```
web/        Next.js 16 site + admin (App Router, React 19, TypeScript)
supabase/   migrations/ 0001–0016 for DB1 (hot: products, offers, settings...), cold/0001_cold.sql for DB2
            (price_history, clicks, product_views; DB1 reads them via postgres_fdw)
scraper/    Node/TypeScript scraper (tsx), run by GitHub Actions; also the alert worker (src/alerts.ts)
.github/    workflows/ scrape.yml (hourly), alerts.yml (every 30 min), backup.yml (daily, encrypted)
```

## Run locally

```bash
cd web
cp .env.example .env.local   # leave Supabase vars empty to use mock data
npm install
npm run dev                  # http://localhost:3000
```

With no Supabase env the site renders from `web/lib/mock.ts`, and `/admin` opens without login in `next dev` only.

## Supabase

1. Create a project (region: Mumbai `ap-south-1`).
2. Apply the migration, either with the CLI:
   ```bash
   supabase link --project-ref <ref>
   supabase db push
   ```
   or run every file in `supabase/migrations/` in order (0001 → 0016) in the SQL editor (0016: deploy the web app first,
   then run `supabase/maintenance/vacuum_db1.sql`; see HANDOFF.md "2 lakh plan").
   The cold DB (second project) gets `supabase/cold/0001_cold.sql`; then set the fdw server/user mapping in 0011.
3. Create the admin user under Authentication → Users (email + password) and add that email to `ADMIN_EMAILS`.

## Environment variables

| Variable | Used by | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | web | Canonical URL for sitemap and share links |
| `NEXT_PUBLIC_SUPABASE_URL` | web | |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web | Public reads (RLS limits to approved data) |
| `SUPABASE_SERVICE_ROLE_KEY` | web (server), scraper | Writes: clicks, alerts, approvals, scraping. Never expose |
| `ADMIN_EMAILS` | web | Comma-separated emails allowed into `/admin` |
| `SUPABASE_URL` | scraper | Same as the public URL |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | scraper | Failure alerts |
| `OPENAI_API_KEY` | scraper | Optional, for the AI parse fallback (not wired yet) |
| `SCRAPE_SECRET` | web, scraper | Shared secret for the `/api/scrape/*` proxy routes (header `x-scrape-secret`). Unset = routes disabled |
| `SNAPDEAL_PROXY_URL`, `SHOPSY_PROXY_URL`, `JIOMART_PROXY_URL` | scraper | `https://<domain>/api/scrape/<store>`; fetch these stores from Vercel bom1 (India) |
| `AUTO_APPROVE` | scraper | `1` = publish new products immediately instead of the admin queue |
| `BREVO_API_KEY` or `RESEND_API_KEY` | web, alerts worker | Email alerts. `EMAIL_PROVIDER` (brevo/resend) optional |
| `EMAIL_FROM` | web, alerts worker | Verified sender, e.g. `ApnaKart <alerts@yourdomain.in>` |
| `CUELINKS_CID` | web | Fallback only; the per-store affiliate setup is in Admin → Settings |
| `SUPABASE_DB_URL`, `SUPABASE_COLD_DB_URL`, `BACKUP_PASSPHRASE` | backup workflow | Session pooler strings (port 5432) for DB1 and DB2 |

## Deploy to Vercel

1. Import the repo, set **Root Directory** to `web`.
2. Add the web env vars above.
3. Functions run in **Mumbai (`bom1`)** via `web/vercel.json`, so `/go/*` and server actions run close to users and Indian stores.
4. Deploy. Pages are ISR (revalidate hourly).

## Scraper

```bash
cd scraper
cp .env.example .env && npm install
DRY_RUN=1 npx tsx src/index.ts --store flipkart --category earrings   # parse only
npx tsx src/index.ts --store snapdeal --category jewellery             # root slug = all its leaves
npm run crawl                                    # all stores × all leaves, resumes from crawl-progress.json
npm run bulk -- --stores flipkart,croma --target 120000   # grow the catalogue; stops at the target or the size guard
```

Size guard: above `settings.max_db_mb` (default 400 MB, `db_size_mb()` from migration 0016) the scraper only refreshes
offers of known products and creates no new ones.

Category-driven: the scraper loads every leaf category (`parent_id` not null) and its `search_query` from Supabase
(fallback: the copy in `src/lib/categories.ts`) and assigns products to the leaf. Per store × leaf it crawls page after
page until a page has 0 new items ≤ ₹999, the store returns nothing, 2 pages fail in a row, or the page cap (admin → Settings, else `SCRAPE_MAX_PAGES`, else 50).
2.5–6 s random delay between requests; 403/429/529 → back off, then skip the store if it persists.
Progress (store, category, pages, items) is kept in `scraper/crawl-progress.json`; `--resume` continues from it.

GitHub Actions (`.github/workflows/scrape.yml`) runs hourly: each run crawls the next of 40 slices of the ~150 leaves on
every store (each store × category refreshes about every 40 h), plus a 5-page refresh of popular leaves. Repo secrets:
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SCRAPE_SECRET`, `SNAPDEAL_PROXY_URL`, `SHOPSY_PROXY_URL`, `JIOMART_PROXY_URL`,
`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `AUTO_APPROVE`.

Adapters: Flipkart parses `window.__INITIAL_STATE__` (shared with Shopsy in `src/lib/flipkartState.ts`); JioMart reads Fynd catalog JSON; Snapdeal parses `product-tuple-listing` tiles. Shopsy, Snapdeal and JioMart search block non-Indian IPs, so they go through the web app's `/api/scrape/<store>` routes (Vercel `bom1`) when the `*_PROXY_URL` vars are set.
