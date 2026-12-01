/**
 * Cross-store matching backfill (migration 0006). Uses the service key from scraper/.env.
 *
 *   npx tsx src/match.ts                 # features for products that have none, match every ungrouped product, refresh cards
 *   npx tsx src/match.ts --reset         # clear automatic groups first, then the above (full rebuild)
 *   npx tsx src/match.ts --root earbuds  # only one root category
 *   npx tsx src/match.ts --batch 300     # products per RPC call (default 400; keep each call < 8 s)
 *
 * All matching logic lives in SQL (public.match_product); this script only calls it in batches so every
 * request stays inside Supabase's API statement timeout.
 */
import { db } from "./lib/db.js";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const has = (name: string) => process.argv.includes(`--${name}`);

async function rpc<T>(fn: string, args: Record<string, unknown> = {}, tries = 3): Promise<T> {
  for (let t = 1; ; t++) {
    const { data, error } = await db().rpc(fn, args);
    if (!error) return data as T;
    if (t >= tries) throw new Error(`${fn}: ${error.message}`);
    console.warn(`[match] ${fn} failed (${error.message}), retrying`);
    await new Promise((r) => setTimeout(r, 1500 * t));
  }
}

async function main() {
  const batch = Number(arg("batch") ?? 400);
  let root: number | null = null;
  const rootSlug = arg("root");
  if (rootSlug) {
    const { data, error } = await db().from("categories").select("id, parent_id").eq("slug", rootSlug).maybeSingle();
    if (error || !data) throw new Error(`Unknown category ${rootSlug}`);
    root = (data.parent_id as number | null) ?? (data.id as number);
  }

  if (has("reset")) console.log(`[match] reset: ${await rpc<number>("match_reset", { p_root: root })} products ungrouped`);

  let features = 0;
  for (;;) {
    const n = await rpc<number>("match_refresh_features", { p_limit: 2000 });
    features += n;
    if (!n) break;
    process.stdout.write(`\r[match] features ${features}`);
  }
  console.log(`\n[match] features computed for ${features} products`);

  let after: string | null = null;
  let processed = 0;
  let grouped = 0;
  const t0 = Date.now();
  for (;;) {
    type Batch = { last_id: string | null; processed: number; grouped: number };
    const r: Batch = await rpc<Batch>("match_backfill_batch", {
      p_after: after,
      p_limit: batch,
      p_root: root,
    });
    if (!r.processed) break;
    processed += r.processed;
    grouped += r.grouped;
    after = r.last_id;
    process.stdout.write(`\r[match] checked ${processed}, matched ${grouped} (${Math.round((Date.now() - t0) / 1000)} s)`);
  }
  console.log(`\n[match] done: ${processed} products checked, ${grouped} new matches`);

  const { count: groupedProducts } = await db().from("products").select("id", { count: "exact", head: true }).not("match_group_id", "is", null);
  console.log(`[match] products in a match group: ${groupedProducts ?? "?"}`);

  const req = await db().rpc("request_product_cards_refresh");
  if (req.error) {
    const { error } = await db().rpc("refresh_product_cards");
    if (error) console.warn(`[match] refresh_product_cards: ${error.message} (the 15-minute pg_cron job will pick it up)`);
  }
  console.log("[match] product cards refresh requested");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
