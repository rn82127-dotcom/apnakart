export const config = {
  supabaseUrl: process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  telegramToken: process.env.TELEGRAM_BOT_TOKEN || "",
  telegramChatId: process.env.TELEGRAM_CHAT_ID || "",
  maxPrice: 999,
  maxPages: Number(process.env.SCRAPE_MAX_PAGES || 10),
  delayMin: Number(process.env.SCRAPE_DELAY_MS_MIN || 2500),
  delayMax: Number(process.env.SCRAPE_DELAY_MS_MAX || 6000),
  dryRun: process.env.DRY_RUN === "1",
  userAgent:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
};
