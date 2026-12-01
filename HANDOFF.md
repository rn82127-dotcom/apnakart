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
