# ApnaKart

Price comparison and deals for products **up to ₹999** across Flipkart, Shopsy, JioMart and Snapdeal.

```
web/        Next.js 14 site + admin (App Router, TypeScript, Tailwind)
supabase/   SQL migrations (schema, RLS, seed)
scraper/    Node/TypeScript scraper (tsx), run hourly by GitHub Actions
.github/    workflows/scrape.yml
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
   or paste `supabase/migrations/0001_init.sql` into the SQL editor.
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

## Deploy to Vercel

1. Import the repo, set **Root Directory** to `web`.
2. Add the web env vars above.
3. Functions run in **Mumbai (`bom1`)** via `web/vercel.json`, so `/go/*` and server actions run close to users and Indian stores.
4. Deploy. Pages are ISR (revalidate hourly).

## Scraper

```bash
cd scraper
cp .env.example .env && npm install
DRY_RUN=1 npx tsx src/index.ts --store flipkart   # parse only
npx tsx src/index.ts                             # all stores, writes to Supabase
```

GitHub Actions runs it hourly (`.github/workflows/scrape.yml`). Add repo secrets: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (and optionally `OPENAI_API_KEY`).

Adapters are stubs: real selectors and JSON paths are marked `TODO` in `scraper/src/adapters/*`.
