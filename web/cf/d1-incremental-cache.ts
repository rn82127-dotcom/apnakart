// ISR / data cache for Cloudflare Workers backed by D1 (free plan: 100k row writes/day,
// 5M reads/day), used instead of KV (free plan: only 1,000 writes/day) and the Cache API
// (which does nothing on *.workers.dev).
//
// Table (create once in the D1 database):
//   CREATE TABLE IF NOT EXISTS inc_cache (k TEXT PRIMARY KEY, v TEXT NOT NULL, m INTEGER NOT NULL)
//
// A miss falls back to the pages prerendered at build time, which scripts/cf-deploy.sh copies into
// the Worker's static assets (cdn-cgi/_next_cache, readable only by the Worker). So no page has to
// be rendered on the Worker on its first visit after a deploy.
import { getCloudflareContext } from "@opennextjs/cloudflare";
import staticAssetsCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

type D1 = {
  prepare(sql: string): { bind(...a: unknown[]): { first<T>(): Promise<T | null>; run(): Promise<unknown> } };
};

const BINDING = "NEXT_INC_CACHE_D1";

function db(): D1 | null {
  const d = (getCloudflareContext().env as Record<string, unknown>)[BINDING] as D1 | undefined;
  if (!d) return null;
  return d;
}

function keyOf(key: string, cacheType?: string) {
  return `${process.env.OPEN_NEXT_BUILD_ID ?? "b"}/${cacheType ?? "cache"}/${key}`;
}

const cache = {
  name: "apnakart-d1-incremental-cache",
  async get(key: string, cacheType?: string) {
    const d = db();
    if (!d) return null;
    try {
      const row = await d.prepare("SELECT v, m FROM inc_cache WHERE k = ?").bind(keyOf(key, cacheType)).first<{ v: string; m: number }>();
      if (row) return { value: JSON.parse(row.v), lastModified: row.m };
    } catch (e) {
      console.error("d1 cache get", e);
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (await staticAssetsCache.get(key, cacheType as any)) as any;
    } catch {
      return null;
    }
  },
  async set(key: string, value: unknown, cacheType?: string) {
    const d = db();
    if (!d) return;
    try {
      await d
        .prepare("INSERT INTO inc_cache (k, v, m) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, m = excluded.m")
        .bind(keyOf(key, cacheType), JSON.stringify(value), Date.now())
        .run();
    } catch (e) {
      console.error("d1 cache set", e);
    }
  },
  async delete(key: string) {
    const d = db();
    if (!d) return;
    try {
      await d.prepare("DELETE FROM inc_cache WHERE k = ?").bind(keyOf(key, "cache")).run();
    } catch (e) {
      console.error("d1 cache delete", e);
    }
  },
};

export default cache;
