import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";
import { withRegionalCache } from "@opennextjs/cloudflare/overrides/incremental-cache/regional-cache";
import d1IncrementalCache from "./cf/d1-incremental-cache";

// ISR cache in D1 (free: 100k writes/day; KV free allows only 1k/day), with a per-colo
// regional cache in front. Revalidation runs in the same Worker (memory queue).
export default defineCloudflareConfig({
  incrementalCache: withRegionalCache(d1IncrementalCache, { mode: "long-lived" }),
  queue: memoryQueue,
  enableCacheInterception: true,
});
