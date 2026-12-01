/**
 * Refresh-interval gate (admin → Settings → Auto-refresh interval).
 *   npx tsx src/gate.ts popular <store>            due when the last popular refresh of <store> is ≥ popular minutes ago
 *   npx tsx src/gate.ts others <store> <slices>    due when the last slice run is ≥ others/slices minutes ago;
 *                                                  also prints slice=k/n from a round-robin counter in refresh_state
 * Prints "run=true|false" (GitHub Actions output format) and stamps the time when due. Fails open (run=true).
 */
import { db } from "./lib/db.js";
import { loadSettings, settings } from "./lib/settings.js";

async function main() {
  const [kind, store, slicesRaw] = process.argv.slice(2);
  if (kind !== "popular" && kind !== "others") throw new Error("usage: gate.ts popular|others <store> [slices]");
  await loadSettings();
  const slices = Math.max(1, Number(slicesRaw) || 1);
  const minutes = kind === "popular" ? settings.refresh.popular : settings.refresh.others / slices;
  const key = `${kind}:${store}`;
  const { data } = await db().from("settings").select("value").eq("key", "refresh_state").maybeSingle();
  const state = (data?.value ?? {}) as Record<string, string>;
  const last = state[key] ? new Date(state[key]).getTime() : 0;
  // 5-minute grace so an hourly cron is not skipped for starting a little early.
  const due = Date.now() - last >= (minutes - 5) * 60_000;
  let slice = 0;
  if (due) {
    state[key] = new Date().toISOString();
    if (kind === "others") {
      // Round-robin: each due run takes the next slice, so every slice is crawled whatever the interval.
      const n = Number(state[`slice:${store}`] ?? -1);
      slice = Number.isInteger(n) ? (n + 1) % slices : 0;
      state[`slice:${store}`] = String(slice);
    }
    await db().from("settings").upsert({ key: "refresh_state", value: state, updated_at: new Date().toISOString() }, { onConflict: "key" });
  }
  console.log(`run=${due}`);
  if (kind === "others") console.log(`slice=${slice}/${slices}`);
}

main().catch((e) => {
  console.error("[gate]", (e as Error).message);
  console.log("run=true");
  if (process.argv[2] === "others") console.log(`slice=${Math.floor(Date.now() / 3_600_000) % Math.max(1, Number(process.argv[4]) || 1)}/${Math.max(1, Number(process.argv[4]) || 1)}`);
});
