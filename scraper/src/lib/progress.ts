import { mkdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync } from "node:fs";
import { config } from "../config.js";
import { sleep } from "./http.js";

/**
 * Crawl progress per store × leaf category, in scraper/crawl-progress.json (override: CRAWL_PROGRESS_FILE).
 * Several store processes may run in parallel, so every write is read-modify-write under a mkdir lock.
 */
export interface ProgressEntry {
  store: string;
  category: string;
  pagesDone: number; // highest listing page fetched successfully
  items: number; // items ≤ ₹999 kept (cumulative within this crawl cycle)
  exhausted: boolean; // stopped naturally: a page gave 0 new items ≤ ₹999 or the store returned no more results
  failed?: string | null; // last error, when the category stopped on failures
  startedAt: string; // start of this crawl cycle for the entry
  updatedAt: string;
}
type ProgressFile = Record<string, ProgressEntry>;

export const PROGRESS_FILE = process.env.CRAWL_PROGRESS_FILE || "crawl-progress.json";
const LOCK = `${PROGRESS_FILE}.lock`;

export const progressKey = (store: string, category: string) => `${store}:${category}`;

export function readProgress(): ProgressFile {
  try {
    return JSON.parse(readFileSync(PROGRESS_FILE, "utf8")) as ProgressFile;
  } catch {
    return {};
  }
}

async function withLock<T>(fn: () => T): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      mkdirSync(LOCK);
      break;
    } catch {
      // Break a stale lock (holder crashed) after 30 s.
      try {
        if (Date.now() - statSync(LOCK).mtimeMs > 30_000) rmdirSync(LOCK);
      } catch {}
      if (i > 200) throw new Error("could not lock progress file");
      await sleep(50 + Math.random() * 100);
    }
  }
  try {
    return fn();
  } finally {
    try {
      rmdirSync(LOCK);
    } catch {}
  }
}

export async function saveProgress(entry: ProgressEntry) {
  if (config.dryRun && !process.env.CRAWL_PROGRESS_FILE) return; // dry runs do not touch the real progress file
  await withLock(() => {
    const all = readProgress();
    all[progressKey(entry.store, entry.category)] = entry;
    const tmp = `${PROGRESS_FILE}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(all, null, 1));
    renameSync(tmp, PROGRESS_FILE);
  });
}

/**
 * Where to resume a store × category. An entry counts only if its cycle started within maxAgeHours;
 * older entries are a previous refresh cycle and the category is crawled again from page 1.
 */
export function resumePoint(entry: ProgressEntry | undefined, maxPages: number, maxAgeHours: number) {
  const fresh = entry && Date.now() - Date.parse(entry.startedAt) < maxAgeHours * 3_600_000;
  if (!entry || !fresh) return { skip: false, startPage: 1, entry: undefined };
  if (entry.exhausted || entry.pagesDone >= maxPages) return { skip: true, startPage: entry.pagesDone + 1, entry };
  return { skip: false, startPage: entry.pagesDone + 1, entry };
}
