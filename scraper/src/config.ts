import { existsSync } from "node:fs";

// Load scraper/.env for local runs (CI passes real env vars instead). Never log these values.
if (existsSync(".env")) process.loadEnvFile(".env");

// Mutable: lib/settings.ts overrides maxPages / autoApprove from the DB settings table at start-up.
export const config = {
  supabaseUrl: process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  telegramToken: process.env.TELEGRAM_BOT_TOKEN || "",
  telegramChatId: process.env.TELEGRAM_CHAT_ID || "",
  maxPrice: 999,
  maxPages: Number(process.env.SCRAPE_MAX_PAGES || 50), // hard cap on listing pages per store × category (settings win)
  maxConsecutiveFailures: 2, // stop a category after this many failed pages in a row
  // Stop cleanly (progress saved) once a run has used this many minutes; 0 = no limit.
  timeBudgetMin: Number(process.env.SCRAPE_TIME_BUDGET_MIN || 0),
  // Blocked (403/429/529): wait this long, then retry; give up on the store after this many blocked categories in a row.
  blockBackoffMs: Number(process.env.SCRAPE_BLOCK_BACKOFF_MS || 180_000),
  maxBlockedCategories: Number(process.env.SCRAPE_MAX_BLOCKED || 3),
  // --resume: progress entries younger than this belong to the current crawl cycle.
  resumeMaxAgeHours: Number(process.env.SCRAPE_RESUME_MAX_AGE_H || 12),
  autoApprove: process.env.AUTO_APPROVE === "1", // new products go live immediately instead of the admin queue
  // Indian-egress fetch proxy (web/app/api/scrape/*, Vercel bom1) for stores that block non-Indian IPs.
  scrapeSecret: process.env.SCRAPE_SECRET || "",
  snapdealProxyUrl: process.env.SNAPDEAL_PROXY_URL || "",
  shopsyProxyUrl: process.env.SHOPSY_PROXY_URL || "",
  jiomartProxyUrl: process.env.JIOMART_PROXY_URL || "",
  myntraProxyUrl: process.env.MYNTRA_PROXY_URL || "",
  delayMin: Number(process.env.SCRAPE_DELAY_MS_MIN || 2500),
  delayMax: Number(process.env.SCRAPE_DELAY_MS_MAX || 6000),
  dryRun: process.env.DRY_RUN === "1",
  userAgent:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
};
