# ApnaKart — Handoff / Continue-from-here prompt

Paste this whole file into a new AI session (with the ApnaKart.zip) to continue the work.

## Project
BuyHatke-style price comparison + deals site. Only products up to ₹999. No Meesho. Revenue from affiliate links (Cuelinks for Flipkart/Shopsy/Myntra/Snapdeal; Amazon Associates tag). MVP stores: Flipkart, JioMart, Shopsy, Snapdeal. All site and admin text in English. Design is approved and frozen (previews in out/design-previews): navy/indigo, saffron accent, purple gradient, BLUE filter sidebar, Poppins + Inter, custom SVG icons, real product photos, 3D bell. Ask the owner before each big step.

## Live infrastructure
- Site: https://apanakart.vercel.app (Vercel project "apnakart", Hobby plan, functions in bom1/Mumbai). Hobby is not for commercial use: move to Pro (~$20/mo) or another host before launch.
- Supabase project "apnakart", ref tvhjiyysjjetksmicope, region ap-south-1 (Mumbai), free plan. URL https://tvhjiyysjjetksmicope.supabase.co. Keys: Supabase dashboard → Project Settings → API Keys → Legacy API keys (anon, service_role).
- Vercel env vars set: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAILS=sanjeeb005@gmail.com, NEXT_PUBLIC_SITE_URL, SCRAPE_SECRET.
- Admin login (/admin/login) = Supabase email + password. Create the user in Supabase → Authentication → Add user (sanjeeb005@gmail.com, auto-confirm).
- Migrations applied: 0001_init.sql, 0002_subcategories.sql (12 root + 54 sub-categories with search_query), 0003_product_cards_fast.sql (product_cards_mv materialized view, refreshed every 15 min by pg_cron; call refresh_product_cards() after big changes).

## Local setup
- web/.env.local: NEXT_PUBLIC_SITE_URL=http://localhost:3000, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAILS. Then `cd web && npm install && npm run dev`. If pages show no products, stop dev, delete web/.next, restart.
- scraper/.env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SCRAPE_SECRET (same as Vercel), SNAPDEAL_PROXY_URL / SHOPSY_PROXY_URL / JIOMART_PROXY_URL = https://apanakart.vercel.app/api/scrape/{snapdeal|shopsy|jiomart}, optional AUTO_APPROVE=1, SCRAPE_MAX_PAGES, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.
- Run scraper: `cd scraper && npm install && npx tsx src/index.ts --store flipkart --category earrings` (DRY_RUN=1 DEBUG=1 to test).

## How each store is scraped
- Flipkart: direct fetch (any server). Data in window.__INITIAL_STATE__ → productInfo.value; pricing.prices[] FSP = MRP, SPECIAL_PRICE = price. URL filter price ≤ 999.
- Shopsy: plain fetch only works from India → Vercel bom1 route /api/scrape/shopsy. Data in __NEXT_DATA__ (same productInfo shape). Parser scraper/src/lib/flipkartState.ts.
- Snapdeal: Indian IP only → /api/scrape/snapdeal (HTML or ?format=json); page 2+ uses /acors/json/product/get/search/... endpoint.
- JioMart: Fynd storefront; /api/scrape/jiomart calls the Fynd catalog API with the page's public app credentials and header x-location-detail (pincode, JIOMART_PINCODE default 400020).
- All /api/scrape/* routes need header x-scrape-secret = SCRAPE_SECRET.
- Amazon: no scraping (Associates terms) — use Telegram deals or the official API later. Myntra: later.

## Done (30 Nov 2026)
1. Supabase project + migrations.
2. Vercel deploy (bom1) + env.
4. Real scrapers for all 4 stores; bulk crawl of all 54 sub-categories (see scraper/crawl-progress.json for progress).
- Website features: mixed feed across categories (daily-seeded interleave), ₹0–999 price filter, category tree with sub-categories, server-side filters + "Load more" pagination (/api/products), product page price comparison across stores + price history + "updated X min ago", /price-drops (fallback "Biggest discounts today"), /coupons + /admin/coupons CRUD, wishlist (localStorage) + /wishlist.

- Design audit of all pages (mobile overflow, footer, cards "New listing"), new brand logo (header, footer, favicon, admin, login), grids 16 per load.
- Admin screens (migration 0004_admin_stats.sql): dashboard, products editor + bulk actions, approval queue, CSV import (template) + CSV delete, category mapping, settings, clicks analytics, scrape runs, coupons. AI assistant = "Coming soon". Dev-only ADMIN_DEV_BYPASS=1 works only under next dev.

## Update 30 Nov 2026 (v2)
- Left/right arrow carousels (components/Carousel.tsx) on Categories, Today's Price Drops, Coupons & Bank Offers, Similar Products.
- Similar products: up to 24, same sub-category then root, under similarCeiling(price) (max ₹999). "View all" opens /similar/[slug] (full listing with filters + Load more).
- Coupons & Bank Offers: DB coupons + standing bank-card offers (lib/standing-offers.ts, sources listed in the file; re-check every few months). Fixed the coupons query (valid_until timestamp now quoted in the PostgREST or-filter). Product page shows offers for the best store.
- Key Specs: lib/specs.ts builds rows from saved specs + title (material, pack, colour, size, Bluetooth, ideal for) + live offers. Scraper now saves Flipkart keySpecs/subtitle and JioMart attributes, and backfills thin specs on existing products during crawls.
- Grids: 32 products per page / Load more (lib/listing.ts PAGE_SIZE, home HOME_PAGE_SIZE).
- New /categories page (all roots + sub-categories).

## Live status 30 Nov 2026 (done by Hark with owner's Supabase + Vercel tokens)
- Deployed to production via Vercel API (project region set to bom1; deployment regions ["bom1"]). Domain now https://apanakart.vercel.app; NEXT_PUBLIC_SITE_URL and Supabase auth site_url/redirects updated.
- Migration 0005_myntra_croma.sql applied.
- Croma: ~485 products ≤ ₹999 live (back covers, cables/chargers, earphones, speakers, backpacks, sling bags, screen guards, holders, smartwatches, lunch boxes). Croma's search is fuzzy, so croma.ts only runs categories in its RELEVANT map and requires the title to match.
- Myntra: tested from Vercel bom1 -> still the "Site Maintenance" block page (Myntra blocks cloud/datacenter IPs, even in India). Needs a residential Indian proxy or an affiliate product feed.
- Meesho: experimental /api/scrape/meesho (bom1) -> Akamai "Access Denied". Not usable without a residential proxy; Meesho has no affiliate commission anyway.

## Myntra + Croma (added 30 Nov 2026)
- Croma: scraper/src/adapters/croma.ts uses api.croma.com search (price-asc), works from any IP, no proxy. Tested live: earbuds/chargers return items ≤ ₹999 with key specs. Run `npx tsx src/index.ts --store croma`.
- Meesho: not added (Akamai 'Access Denied' to automated requests; owner's original rule was no Meesho).

### Myntra (untested from India)
- Migration 0005_myntra_croma.sql adds stores 5 (Myntra) and 6 (Croma). Scraper adapter scraper/src/adapters/myntra.ts parses window.__myx.searchData (or gateway JSON via ?format=json).
- Myntra blocks non-Indian IPs: set MYNTRA_PROXY_URL=https://apanakart.vercel.app/api/scrape/myntra (scraper .env + GitHub secret).
- First test: `DRY_RUN=1 DEBUG=1 npx tsx src/index.ts --store myntra --category earrings`.
- Amazon: no scraping. Needs Amazon Associates + Creators API (10 qualifying sales in 30 days).

## Remaining (in order)
- Bulk crawl: check scraper/crawl-progress.json; resume with `npm run crawl` in scraper/.
- Scraper should read SCRAPE_MAX_PAGES / auto_approve / refresh intervals from the settings table (admin Settings screen) instead of env.
3. GitHub: push this code to github.com/sanjeeb777/apnakart (main), add .github/workflows/scrape.yml (hourly, rotating categories), Actions secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SCRAPE_SECRET, SNAPDEAL_PROXY_URL, SHOPSY_PROXY_URL, JIOMART_PROXY_URL, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, AUTO_APPROVE. (Blocked: the owner's GitHub is linked to another Hark account.)
5. Duplicate detection + smart matching of the same product across stores (keep variants like 64GB vs 128GB and colours separate), price verification, failed products list.
6. Cuelinks deep links for affiliate URLs + affiliate link checker; coupon feed (coupons table is empty, add via admin for now).
7. Price alerts: email + web push (WhatsApp later). Back-in-stock alerts.
9. Telegram channel auto-post deals.
10. AI assistant is live (/api/assistant, components/Assistant.tsx). Works without a key; add AI_API_KEY (+ AI_BASE_URL, AI_MODEL) in Vercel for AI-written replies.
- Known gaps: ratings are null on Flipkart search pages; popularity = 0 for all products; new products currently auto-approved (AUTO_APPROVE=1) — switch off once the approval queue is used.
- Pending: domain + trademark check.

## Update 30 Nov 2026 (evening)
- Affiliate: every Buy click goes /go/[offerId] -> https://linksredirect.com/?cid=290681&source=linkkit&url=<store url> (Cuelinks channel 290681; override with env CUELINKS_CID). Amazon excluded. Test on 30 Nov: Cuelinks redirected all 5 stores to the plain store URL (no affiliate params), so check channel + campaign approval in the Cuelinks dashboard.
- Price refresh: scraper/refresh.sh (popular leaves + rotating slice k/4, all stores except myntra/meesho). Run by a Hark scheduled task at 00:30/06:30/12:30/18:30 IST. scraper/.env needs AUTO_APPROVE=1 and SNAPDEAL/SHOPSY/JIOMART_PROXY_URL=https://apanakart.vercel.app/api/scrape/<store>.
- Croma products (485) were pending; approved. Price drops come from product_cards_mv (pg_cron refresh every 15 min).
- Amazon: no Associates account; Keepa API is paid (Starter EUR 49/month), owner declined. No scraping.

## 30 Nov 2026: affiliate networks
- Cuelinks: new channel 339420 for apanakart.vercel.app (Website/Blog); verification meta tag in web/app/layout.tsx (metadata.other). Flipkart/Shopsy/Snapdeal/JioMart/Croma campaigns are PAUSED by advertiser on Cuelinks, so no commission there right now. Channel 339420 verified 30 Nov 2026; /go default cid now 339420.
- INRDeals publisher account (sanjeeb005) created, Under review. Plan: route Flipkart/Snapdeal/Croma/JioMart via INRDeals once approved.
- Admitad publisher sign-up in progress for Shopsy.

## Cross-store matching (added 30 Nov 2026, LIVE)
- Migration `supabase/migrations/0006_match_groups.sql` (applied to live 30 Nov 2026). Each store listing stays its own product; listings that are the same item at DIFFERENT stores share `products.match_group_id`.
- All logic is in SQL (single source of truth, tested in PGlite): `match_features(title, brand)` (brand key, title head/whole title normalised, model tokens, size signature = pack count / GB / ml / g / mAh / W / cm / "without X", colours, gender) stored in side table `product_match` (trigger on insert or title/brand/category change); `match_score()` (pg_trgm similarity + variant/colour/gender/price-ratio ≤ 2.5 rules); `match_product(id)` assigns groups (same root category + brand + size block only, never two listings of one store, skips ambiguous titles that have a near-identical twin at the same store).
- Cards: `product_cards` / `product_cards_mv` now give one card per group (`is_primary`) with the group's lowest price, `store_count`, `store_slugs`, `group_size`, `match_group_id`. Web listings filter `is_primary` automatically (detected at runtime); product page loads offers of every approved product in the group (Compare Prices, lowest highlighted).
- Admin → Products: "Group of N · Unlink" (`match_unlink`: removes the product and sets `products.match_locked` so it is never regrouped) and "Matching off · Allow matching" (`match_unlock`).
- Scraper: `upsertItems` calls `match_products(newIds)` after saving offers (non-fatal if it fails).
- Backfill / full rebuild: `cd scraper && npx tsx src/match.ts` (add `--reset` to clear automatic groups first, `--root earbuds` for one root). Via SQL editor instead: `select match_refresh_features(15000);` until 0, then `select match_backfill_batch(null, 20000);` repeating with the returned last_id until processed = 0, then `select refresh_product_cards();`. After changing match_features(): `truncate product_match;` and re-run.
- Tests: `cd scraper && npm test` (PGlite + pg_trgm; 12 tests incl. boAt Airdopes 141 match, 64GB vs 128GB, pack of 2 vs 1, colours, designs).
- Live result 30 Nov: 199 groups / 403 products, 0 same-store violations. Deliberately precision-first (manual review of a 60-group sample on a copy of live data: ~85–90% clearly correct; misses are favoured over wrong merges). Known weak spots: lipstick shades missing from one title, generic one-line titles. Use Unlink for bad groups.

## Update 1 Dec 2026: Part 2 done (fake features + legal pages) — LIVE
- Migration 0007_alerts_newsletter_ratelimit.sql (applied live): `rate_limits` table + `rate_limit_hit(ip, action, max)` (per IP per hour, rows older than 1 day auto-deleted), `subscribers` (email, consent_at, confirmed, unsubscribe_token), `alerts.consent_at`.
- Price alert: email now required, honeypot field `website`, rate limit 10/IP/hour (lib/guard.ts). Toast is honest: "Saved at ₹X. We'll email you when alerts go live." Switch back to "Alert set" in Part 6.
- Newsletter: saves to `subscribers` (app/newsletter-actions.ts), honeypot `company`, 5/IP/hour. Toast: "Saved. We'll email you when the newsletter starts."
- New pages: /about, /contact, /privacy (DPDP Act 2023 wording), /terms, /affiliate-disclosure (components/legal/LegalPage.tsx, contact email env NEXT_PUBLIC_CONTACT_EMAIL, default sanjeeb005@gmail.com). Footer links fixed; social icons removed (no real accounts yet, add back with real URLs).
- "every hour" text replaced with "Prices updated several times a day" (Footer, Hero, BatchPage, category page).
- Deploy script: /deploy.py style upload via Vercel API (v2/files + v13/deployments, target production, regions bom1).

## Update 1 Dec 2026: Part 3 done (freshness + price drops) — LIVE
- Migration 0008_freshness_drops.sql (applied live): settings `freshness` {stale_hours 72, verify_after_hours 48, verify_batch 60} and `price_drops` {window_hours 48, min_pct 5}; `setting_num()` helper; `product_cards` view now ignores offers with last_checked_at older than stale_hours (listings, drops, lowest price, store counts), and `drop` > 0 only when the latest price change is inside window_hours and ≥ min_pct. Same columns, so product_cards_mv just refreshes (pg_cron 15 min). Live after refresh: 68,273 cards, 609 real drops (was 970).
- Admin → Settings: new "Freshness & price drops" card (stale hours, drop window, min %).
- Product page: stale offers stay visible with "Price may have changed", excluded from best/lowest price; products with no fresh offer still open (lib/data.ts staleCardRow). Web stale threshold is lib/data.ts STALE_HOURS (72) — keep in sync with settings.
- JSON-LD: AggregateOffer from fresh in-stock offers only + availability InStock; otherwise Offer with OutOfStock.
- Stale-offer verifier: scraper/src/verify.ts + scraper/src/lib/pageCheck.ts + web route /api/scrape/page (bom1, secret, store hosts allow-list). Picks oldest in-stock offers not checked for verify_after_hours, reads the product page (Flipkart state / JSON-LD / meta). Updates price+stock only on a successful read; 404/410 = out of stock; any failure changes nothing. Runs at the end of scraper/refresh.sh and as job `verify` in scrape.yml (scheduled runs). Parser tested on a Croma page; Flipkart/Shopsy/Snapdeal untested (sandbox IP blocked) — first run: `DRY_RUN=1 npx tsx src/verify.ts --batch 10`. JioMart pages carry no price in JSON-LD, so JioMart offers are left unchanged (they refresh via search crawls).
- Note: today every offer is fresh (0 stale) because the 6-hourly refresh is running. If refreshes stop for 72 h, listings will empty out — keep the scheduled refresh / GitHub Action alive.

## Update 1 Dec 2026: Part 4 done (settings from DB, auto-approve rule, popularity, fast /go) — LIVE
- Migration 0009_popularity_settings.sql (applied live): `product_views` table, `is_bot_ua()`, `compute_popularity()` (3 × clicks + 1 × views, 7 days, bots skipped, max 1 per IP per offer/product per hour; pg_cron hourly at :07; views older than 30 days deleted), index on product_cards_mv(popularity). auto_approve setting is now a rule: {enabled, max_price 999, min_title_length 16, require_image, require_category}.
- Scraper reads settings at start (scraper/src/lib/settings.ts): scrape_limits.per_run_max_pages, auto_approve rule, refresh_interval_minutes. Env (SCRAPE_MAX_PAGES, AUTO_APPROVE) is only a fallback. `--max-pages N` flag overrides per run (popular refresh = 5).
- Refresh intervals: scraper/src/gate.ts (stamps `settings.refresh_state`), used by refresh.sh and scrape.yml ("Interval gate" step).
- Removed the outdated "TODO build affiliate_url" in scraper db.ts.
- Web: /api/view (beacon from product page, bots skipped) → product_views. "Popular" sort appears only when ≥ 50 live cards have popularity > 0 (lib/data.ts POPULAR_MIN_PRODUCTS); otherwise falls back to Recommended.
- /go/[offerId]: redirects first, logs the click in the background with Next 16 `after()` (also /api/view).
- Admin Settings: Auto-approve card now describes the rule (min rating field removed).

## Update 1 Dec 2026: Part 5 done (small data items) — LIVE
- **Price history size (checked 1 Dec 2026):** 11 MB, 73,351 rows (database 295 MB of the 500 MB free limit). Rows are written only on a price change, so nothing is deleted now. Migration 0010 adds `compact_price_history(days)` (for rows older than 180 days keeps only the last row per offer per IST day) and a monthly pg_cron job `compact-price-history` (1st of month, 03:00 IST). It is a no-op until history is 180 days old.
- **Delivery charges:** table `store_delivery_rules` (store_id, fee, free_above, note). Stores don't expose delivery charges in listings, so these are admin estimates: Admin → Settings → "Delivery charges" (blank fee = unknown, no estimate shown). Product page → Compare Prices shows "Est. final ₹X (incl. ₹Y delivery, estimated)" or "(free delivery, estimated)" for in-stock offers when a rule exists. Rules are cached 10 min in `lib/data.ts getDeliveryRules()`. **Currently empty — fill them in admin.**
- **Title updates:** `scraper/src/lib/db.ts upsertItems` now updates an existing product's title when the store's title changes (max 100 per batch; slug never changes so URLs stay stable) and re-runs `match_products` for those products. Returns `retitled` count.
- **Daily backup:** `.github/workflows/backup.yml` runs pg_dump 17 at 02:30 IST through the Supabase session pooler and keeps a private artifact for 30 days. Needs repo secrets `SUPABASE_DB_URL` (session pooler, port 5432, with the DB password) and `BACKUP_PASSPHRASE` (dump is gpg-encrypted because the repo is public). Will run once the repo is pushed (Part 1).

### Restore from a backup
1. GitHub → Actions → "Daily DB backup" → pick a run → download artifact `apnakart-db-YYYY-MM-DD` and unzip → `apnakart-YYYY-MM-DD.dump.gpg`. Decrypt: `gpg -o apnakart-YYYY-MM-DD.dump -d apnakart-YYYY-MM-DD.dump.gpg` (asks for BACKUP_PASSPHRASE). The repo is public, so the dump is always encrypted.
2. Into a fresh Supabase project (recommended) or the same one: install PostgreSQL 17 client tools, then
   `pg_restore --no-owner --no-privileges --clean --if-exists -d "<SESSION_POOLER_URL>" --schema=public apnakart-YYYY-MM-DD.dump`
   (add `--schema=auth` only when restoring into an empty project; restoring `auth` over a live project will log admins out).
3. Re-enable extensions if a fresh project: `create extension if not exists pg_trgm; create extension if not exists pg_cron;` and re-run the pg_cron `cron.schedule(...)` lines from migrations 0003, 0009, 0010.
4. `select refresh_product_cards();` (or wait for the 15-minute cron), then point Vercel env SUPABASE_URL / keys to the project if it changed.
5. To inspect without restoring: `pg_restore -l file.dump` lists contents; `pg_restore -f out.sql file.dump` writes plain SQL.
## Part 1 done (1 Dec 2026): security + GitHub
- web: Next.js 14.2.35 -> 16.4.6 (Turbopack build), React 19.3.1, @supabase/ssr 0.12, postcss 8.5 (npm audit: 0 vulnerabilities). TypeScript pinned ~5.9.
- middleware.ts renamed to proxy.ts (`export async function proxy`), same /admin guard.
- Async request APIs: page `params`/`searchParams` are Promises (awaited at the top of each page), `cookies()` awaited, `getAuthClient()` is now async. `req.ip` removed (uses x-forwarded-for / x-real-ip).
- next.config: `eslint` key removed (not supported in 16). Route-level `preferredRegion` removed (deprecated); bom1 comes from vercel.json + project setting.
- globals.css: duplicate `@import "../styles/home.css"` after the Tailwind directives removed (Turbopack requires @import first; the import at the top stays, same order as before).
- .github/workflows/scrape.yml: manual inputs only reach the shell through env vars and are validated (store allow-list, category ^[a-z0-9,-]+$, max_pages numeric). Node 22 (supabase-js needs native WebSocket), checkout/setup-node v5. Myntra job is skipped until a MYNTRA_PROXY_URL secret exists.
- GitHub: full code on github.com/sanjeeb777/apnakart main. Actions secrets set: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SCRAPE_SECRET, SNAPDEAL/SHOPSY/JIOMART_PROXY_URL (https://apanakart.vercel.app/api/scrape/<store>), AUTO_APPROVE=1. TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID NOT set yet (owner must add them: repo Settings -> Secrets and variables -> Actions).
- Manual test run 1 Dec: flipkart, snapdeal, shopsy, jiomart OK. The hourly schedule now refreshes prices; the old Hark scheduled refresh is no longer needed.
- Deploy: `cd web && npx vercel deploy --prod` (project apnakart, team rohit-projects1).

## 2026-12-01: moved to new accounts, two-database layout
- GitHub: github.com/rn82127-dotcom/apnakart (public). Old repo sanjeeb777/apnakart workflows are disabled.
- Supabase (new org "ApnaKart", ap-south-1):
  - DB1 `tpkbkrygykzzvckincyn` (apnakart_latest): products, offers, matching, categories, coupons, settings, admin. Site + scraper use only this one.
  - DB2 `nulczaipxikebwfrzevy` (apnakart_history): price_history, clicks, product_views. Schema: supabase/cold/0001_cold.sql.
  - DB1 sees DB2 tables as postgres_fdw foreign tables with the same names (migration 0011). Foreign tables have no id column (DB2 fills ids).
  - Price drops come from offers.prev_price / price_changed_at. Price changes go to price_history_queue and pg_cron moves them to DB2 every 5 min.
  - Price-history compaction and the 30-day view prune run as pg_cron jobs inside DB2.
  - If the DB2 password is reset, update DB1: `alter user mapping for public server cold_db options (set password '...')`.
- Capacity: DB1 is ~222 MB for 68.5k products (~2.8 KB each incl. indexes + product_cards_mv). The free 500 MB limit fits roughly 1.5 lakh products. 2 lakh needs Supabase Pro (8 GB) or a slimmer product_cards_mv.
- Vercel env (same project, same URL) now points at DB1. GitHub Actions secrets set on the new repo (no Telegram, no SUPABASE_DB_URL/BACKUP_PASSPHRASE yet).
- New Supabase projects do not grant public tables to anon/authenticated by default; migration grants were added by hand (see 0012_grants.sql).

## Review fixes (2026-12-01, migration 0014)
- service_role EXECUTE grant on all public functions (rate limiter and alert queue were failing on the new project).
- price_history: anon/authenticated SELECT revoked; PDP reads it with the service client.
- compute_popularity: 1 point per IP per hour (user_agent removed from DISTINCT; bots filtered first).
- alerts_queue_due: back-in-stock only after every offer said in_stock=false (stale is not out of stock).
- Alert target must be below today's price (server check); suggestions are all below price.
- products.title_locked: admin title edits are not overwritten by the scraper.
- verify.ts only checks flipkart/shopsy/snapdeal/croma.
- Admin settings now used by the scraper: popular categories and per-store item caps.
- Crawl slices: round-robin counter in refresh_state (any refresh interval covers all 6 slices).
- Tests: harness loads migrations < 0007 only (12/12 pass).
- Backup: separate encrypted dump of DB2 (secret SUPABASE_COLD_DB_URL).
- DB2 cron prune-clicks (12 months, privacy policy).
- Sitemap: 40k products per file, /sitemap-2.xml and /sitemap-3.xml, legal pages added; robots lists all.
- Admin login no longer reveals whether an email is the admin.
- /api/assistant uses the DB rate limiter.
- keepalive.yml re-enables scheduled workflows every 2 weeks (60-day inactivity rule).
- README updated, .env.example files added.

## 2 lakh plan (v18, 2026-12-01): grow DB1 as far as it stays fast → target 1.2 lakh products
The owner changed the goal from a hard 2 lakh to "as many products as the free DB1 holds while staying fast".
Recommendation: **1,20,000 approved products** (`npm run bulk` default `--target`), size guard `max_db_mb = 400`.

### Measured on live DB1 (read-only, 2026-12-01 ~20:40 IST)
- DB 223 MB; 68,545 products, 69,379 offers, 68,294 cards. Postgres 17.12, shared_buffers 224 MB, work_mem 2 MB.
- product_cards_mv 82.8 MB (517 B rows, 47.9 MB of indexes), products 81.1 MB (images[] repeated image_url on every
  row: 165 B), offers 30.2 MB, product_match 16.4 MB → **~3.07 KB per product** + ~13 MB fixed.
- Speed is bound by RAM, not disk: the same count over product_cards_mv took 937 ms cold vs 36 ms warm.
- Site search (title/brand/category name `ilike` on the mv) was a sequential scan: 350 ms warm on 68k cards.
- pg_cron `refresh-product-cards`: 32 runs, avg 13.2 s, max 21.2 s. The product_cards query itself is 1.57 s; the rest
  is the CONCURRENTLY diff, which scales with row width.
- **Scraping is not reaching DB1:** last scrape_runs row 07:19 UTC (12:49 IST) 1 Dec, no `refresh_state` row in
  settings, and most offers were last checked 30 Nov 09:00–10:00 UTC. With the 72 h rule, ~38k listings drop out from
  ~3 Dec 14:30–15:30 IST unless the hourly Action runs against DB1. Check GitHub → Actions → "Scrape prices" (secrets
  SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY must be DB1 `tpkbkrygykzzvckincyn`) before anything else.

### What v18 changes
- 0015_more_categories.sql: 9 new roots (Accessories, Gadgets, Personal Care, Home & Living, Stationery, Sports &
  Fitness, Pet Supplies, Car & Bike, Baby Care) + 96 leaves → 21 roots, **150 leaves**, each with a search_query.
  `category_fill_images()` gives roots without a photo the image of their most-rated live product (end of 0015, daily
  pg_cron 04:10 IST, and at the end of `npm run bulk`); until then the web shows the logo, never a broken image.
- 0016_slim_db1.sql (header has the per-table numbers):
  - product_cards_mv keeps only filter/sort/count/price columns (199 B rows). Display text comes from the new view
    `product_cards_list` (mv LEFT JOIN products on the primary key). Counts never touch products (join removed);
    search runs on products_title_trgm_idx + products_brand_trgm_idx + products_category_idx (live EXPLAIN: 12–150 ms).
  - images: main + 3 extras max, empty when it only repeats image_url; specs: 12 keys, values ≤ 120 chars; a trigger
    keeps both for every writer.
  - Dropped indexes nothing needs (justified in the file): products_status_idx, products_popularity_idx,
    offers_price_idx, offers_store_product_id_idx, offers_last_checked_idx, product_cards_mv_slug, product_cards_mv_store.
    offers fillfactor 90 → the hourly "same price" refresh is a HOT update (no index bloat). All listing, category,
    search and sort indexes stay.
  - batch_counts reads the mv (was the slow product_cards view on every home page).
  - `db_size_mb()`, settings `max_db_mb` = 400, daily prune of cron.job_run_details (7 days).
- web/lib/data.ts reads `product_cards_list` when it exists, else the old wide mv (works before and after 0016).
  Category names come from the categories list; search uses `category_id.in.(…)` for category-name matches.
- Scraper: default 50 pages (settings `scrape_limits.per_run_max_pages` still wins; live value is 40). Size guard:
  above max_db_mb the scraper only refreshes offers of known products and logs `[guard] …`. Admin item caps now limit
  NEW products per run (refreshing is never capped, so a slice no longer stops early and leaves leaves stale).
  Croma skips categories it does not sell instead of logging a failure per leaf. Crawl engine moved to src/lib/crawl.ts.
- `npm run bulk`: resumable bulk crawl (src/bulk.ts), thinnest categories first, stops at --target or the size guard.

### Expected size per product (after 0016 + vacuum)
| | before | after |
|---|---|---|
| product_cards_mv | 1.21 KB | ~0.78 KB |
| products (+ trigram, slug, pk indexes) | 1.18 KB | ~1.02 KB |
| offers | 0.44 KB | ~0.38 KB |
| product_match | 0.24 KB | 0.24 KB |
| **total** | **3.07 KB** | **~2.42 KB** (+ ~15% steady-state bloat ≈ 2.8 KB) |

Today's 68.5k products: 223 MB → ~180 MB after 0016 + VACUUM FULL (~200 MB with plain VACUUM only; the freed space
is reused by new rows either way).

### Why 1.2 lakh (not 2 lakh) on the free plan
- Disk: 120k × 2.42 KB + 13 MB ≈ 303 MB, ~340 MB with bloat → 60 MB under the 400 MB guard, 160 MB under the 500 MB
  hard limit. Disk alone would allow ~1.39 lakh at the guard. Without 0016 the same 120k would be ~430 MB.
- RAM (the speed limit): the hot set for listings + search is the lean mv + its indexes (~0.78 KB), the products heap
  (~0.44 KB), products pk/slug (~0.14 KB) and the two trigram indexes (~0.36 KB) ≈ 1.7 KB/product → ~205 MB at 120k,
  just inside 224 MB shared_buffers. At 150k it is ~260 MB and listings start hitting disk (cold reads were 25× slower).
- mv refresh: lean rows halve the CONCURRENTLY diff (PGlite benchmark: 0.51× the wide mv's refresh time on 30k rows).
  Estimate ≈ 1.6 s query + 5.9 s diff = ~7.5 s at 68k (from 13.2 s today) → **~13 s average, ~21 s worst at 120k**,
  the same as today; ~22 s / ~35 s at 2 lakh.
- Queries at 120k (warm): sorted/filtered page of 32 via the mv indexes 2–5 ms (independent of size); exact counts
  ~25 ms (lean heap 24 MB vs 35 MB today); mixed feed = 21 per-root counts (one pass in total) + small index reads;
  search 12–150 ms via trigram (was 350 ms at 68k and would be ~600 ms at 120k); product page by slug < 5 ms.
- 2 lakh needs Supabase Pro (8 GB disk, more RAM) or a second card DB; nothing in v18 blocks that.

### Freshness at ~150 leaves × 5 stores (scrape.yml)
- Measured from scrape_runs: ~200 Flipkart items/min ≈ 12 s per page (2.5–6 s polite delay + fetch + DB upsert +
  matching). Proxied stores (Shopsy/Snapdeal/JioMart via Vercel bom1) are similar.
- 40 slices (≤ 4 leaves). Each hourly run per store: slice crawl (budget 42 min; worst case 4 × 50 pages × 12 s =
  40 min; with the live 40-page cap 32 min) + popular refresh (8 min) + setup (~3 min) < 60 min job timeout.
- Gate: due when `others / 40` minutes have passed (others = 360 → every hour). A full cycle is 40 runs ≈ **40 h per
  leaf × store** (≤ 48 h target, 32 h margin before the 72 h stale cutoff). Keep admin "others" ≤ 2400 min.
- GitHub limits: public repo → free minutes; 6 store jobs + verify per hour, well under 20 concurrent jobs; each job
  < 1 h (cap 6 h). Popular roots now have ~36 leaves, more than the 8 min popular refresh covers: they are still
  refreshed by the slices; trim admin → Settings → Popular categories to leaf slugs if you want them hourly.
- Verify job: 60 oldest offers per hour (unchanged).

### Apply on live, in this order
1. **Fix the hourly scrape first** (see "Scraping is not reaching DB1" above).
2. Push this repo state (web + scraper + workflows) to GitHub main. scrape.yml now uses 40 slices.
3. Migration 0015 (safe any time, idempotent): SQL editor → paste `supabase/migrations/0015_more_categories.sql` → Run.
   Check: `select count(*) filter (where parent_id is not null) from categories;` → 150.
4. Deploy the web app (data.ts changed; it works on the old and the new schema): `cd web && npx vercel deploy --prod`.
5. Migration 0016 in a quiet hour (02:00–05:00 IST), as one script (SQL editor, or
   `psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/0016_slim_db1.sql`). Takes ~1–2 min (the
   images backfill rewrites every products row); listings wait only during the final mv rebuild (~5–10 s). Peak size
   during the run ≈ 223 + 70 (new row versions) + 53 (new mv) ≈ 350 MB, under 500.
   Check: `select public.db_size_mb(); select count(*) from product_cards_list;` (≈ 68k) and open the site: home,
   a category, search "bottle", a product page, admin.
6. `supabase/maintenance/vacuum_db1.sql`: STEP 1 lines one at a time (no locks). Optional STEP 2 (VACUUM FULL
   products, then offers; each locks its table for ~10–60 s) to give the space back. Expected after: ~180 MB.
7. Bulk crawl from any Linux box (Node 22, `scraper/.env` with SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SCRAPE_SECRET,
   SHOPSY_/SNAPDEAL_/JIOMART_PROXY_URL):
   ```bash
   cd scraper && npm ci
   npm run bulk -- --stores flipkart,croma --target 120000        # direct stores first
   npm run bulk -- --stores shopsy,snapdeal,jiomart --target 120000 # proxied (Vercel bom1)
   # or all at once: npm run bulk     (re-run the same command to resume; Ctrl-C saves progress)
   ```
   +51k products at ~600 new items/min across stores is a few hours; it stops at 120k approved or at 400 MB.
   Watch: `select public.db_size_mb(), (select count(*) from products where status='approved');`
   Expected at 120k: ~300–340 MB, mv refresh ~13 s (check `cron.job_run_details` for refresh-product-cards).
8. After the bulk crawl: plain `vacuum (analyze)` on products, offers, product_match (step 6, STEP 1).

## v19 (1 Dec 2026, 22:45 IST)
- Store icons: new uncropped icons for Flipkart, Snapdeal, Shopsy, Croma (`web/public/img/stores/*-icon.webp`); StoreLogo uses them; CSS `object-fit:contain`.
- Filter sidebar: only 10 root categories, then "See more (N)" / "See less" (`components/Listing.tsx`, SIDE_CATS = 10). Selected categories always stay visible.
- Category photos added: stationery, pet-supplies, car-bike, baby-care (`web/public/img/cat-*.jpg`), forced in `lib/data.ts` (CAT_IMAGE_FIRST).
- INRDeals: account active. Access granted: JioMart (Zc4YCr), Myntra (cXLVcq), Ajio (TCIa8W). Flipkart (qmVTBs) needs access request; Snapdeal paused; Shopsy/Croma not on INRDeals. Inventory id Ag0UBR. Link format `https://linkinr.com/?campaign_id=<id>&inventory_id=Ag0UBR&url=<encoded>`. Default: JioMart + Myntra → INRDeals, others stay Cuelinks. If the DB settings row "affiliate" overrides this, switch in Admin → Settings → Affiliate. Payout details (UPI/bank, phone, address) still empty in INRDeals profile.
- Correction (user, 1 Dec 23:12): Cuelinks Flipkart campaign is NOT paused. Flipkart stays on Cuelinks. Test: /go → linksredirect.com → plain flipkart.com URL with no affid param (from a server IP); confirm the click shows in Cuelinks dashboard.

## v20 (1 Dec 2026, 23:55 IST) — Cuelinks removed
- Cuelinks checked in dashboard: Flipkart, Shopsy, Snapdeal, Croma campaigns "Paused by the advertiser" → no commission. Owner asked to remove Cuelinks.
- lib/affiliate.ts: providers now inrdeals | admitad | none. Defaults: jiomart, myntra, ajio → inrdeals; flipkart, shopsy, snapdeal, croma, amazon → none (plain link) until a network approves them. Old DB values "cuelinks" are ignored (fall back to defaults).
- Admin settings: Cuelinks cid field removed. Cuelinks verification meta tag removed from layout.
- Next: INRDeals Flipkart access request (campaign qmVTBs); Admitad ad space under review.
