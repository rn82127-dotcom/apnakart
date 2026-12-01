/**
 * Every DB1 migration (0001 -> latest) applied in order to PGlite, then twice more for 0015/0016 (idempotency), plus
 * checks on the slim schema: lean product_cards_mv, product_cards_list, images/specs caps, batch_counts, db_size_mb,
 * and that card counts never join products while search uses the products trigram indexes.
 *
 * PGlite has no pg_cron or postgres_fdw: a tiny `cron` stub (schema, job table, schedule/unschedule) stands in, and
 * 0011's foreign tables become local tables (the server / user-mapping statements are stripped).
 */
import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";

const MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), "../../supabase/migrations");
const files = readdirSync(MIGRATIONS).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();
let db: PGlite;

const CRON_STUB = `
create schema if not exists cron;
create table if not exists cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text);
create table if not exists cron.job_run_details (runid bigserial, jobid bigint, start_time timestamptz, end_time timestamptz, status text);
create or replace function cron.schedule(p_name text, p_schedule text, p_command text) returns bigint language sql as $$
  insert into cron.job (jobname, schedule, command) values (p_name, p_schedule, p_command)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
create or replace function cron.unschedule(p_name text) returns boolean language sql as $$
  with d as (delete from cron.job where jobname = p_name returning 1) select count(*) > 0 from d $$;
create or replace function cron.unschedule(p_id bigint) returns boolean language sql as $$
  with d as (delete from cron.job where jobid = p_id returning 1) select count(*) > 0 from d $$;
`;

/** Makes a migration runnable in PGlite (no pgcrypto / postgres_fdw). */
function adapt(sql: string): string {
  return sql
    .replace(/create extension if not exists pgcrypto;/g, "")
    .replace(/create extension if not exists (postgres_fdw|pg_cron);/g, "")
    .replace(/drop server if exists cold_db cascade;/g, "")
    .replace(/create server cold_db[\s\S]*?;\n/g, "")
    .replace(/create user mapping for public server cold_db[\s\S]*?;\n/g, "")
    .replace(/grant usage on foreign server[^;]*;/g, "")
    .replace(/create foreign table ([\w.]+) \(([\s\S]*?)\) server cold_db options \([^)]*\);/g, "create table $1 ($2);");
}

const run = async (f: string) => db.exec(adapt(readFileSync(join(MIGRATIONS, f), "utf8")));
const one = async <T>(q: string, p: unknown[] = []) => (await db.query<T>(q, p)).rows[0];
const plan = async (q: string) => (await db.query<{ "QUERY PLAN": string }>(`explain ${q}`)).rows.map((r) => r["QUERY PLAN"]).join("\n");

before(async () => {
  db = new PGlite({ extensions: { pg_trgm } });
  await db.exec("create role anon; create role authenticated; create role service_role; set check_function_bodies = off;");
  await db.exec(CRON_STUB);
  for (const f of files) await run(f);
});

describe("migrations 0001 -> latest", () => {
  it("applies every file and the last two again (idempotent)", async () => {
    assert.ok(files.includes("0015_more_categories.sql") && files.includes("0016_slim_db1.sql"));
    await run("0015_more_categories.sql");
    await run("0016_slim_db1.sql");
    await run("0015_more_categories.sql");
    await run("0016_slim_db1.sql");
  });

  it("has 150 leaf categories, unique slugs, each with a search query, in sync with the scraper fallback", async () => {
    const c = await one<{ roots: number; leaves: number; noq: number }>(
      "select count(*) filter (where parent_id is null)::int roots, count(*) filter (where parent_id is not null)::int leaves, count(*) filter (where parent_id is not null and coalesce(search_query, '') = '')::int noq from categories",
    );
    assert.equal(c.roots, 21);
    assert.equal(c.leaves, 150);
    assert.equal(c.noq, 0);
    const { FALLBACK_LEAVES } = await import("../src/lib/categories.js");
    const rows = (await db.query<{ slug: string; parent: string; q: string }>(
      "select c.slug, p.slug parent, c.search_query q from categories c join categories p on p.id = c.parent_id")).rows;
    assert.equal(FALLBACK_LEAVES.length, rows.length);
    for (const r of rows) {
      const f = FALLBACK_LEAVES.find((l) => l.slug === r.slug);
      assert.ok(f, `fallback misses ${r.slug}`);
      assert.equal(f!.parent, r.parent, r.slug);
      assert.equal(f!.query, r.q, r.slug);
    }
  });

  it("product_cards_mv is lean and product_cards_list carries the display text", async () => {
    const cols = (await db.query<{ attname: string }>(
      "select attname from pg_attribute where attrelid = 'product_cards_mv'::regclass and attnum > 0 and not attisdropped")).rows.map((r) => r.attname);
    for (const gone of ["title", "slug", "image_url", "brand", "category_name", "root_category_name", "status"]) assert.ok(!cols.includes(gone), gone);
    for (const kept of ["id", "price", "mrp", "discount_pct", "drop", "popularity", "rating", "is_primary", "store_slugs", "category_slug", "root_category_slug", "offer_id", "match_group_id"])
      assert.ok(cols.includes(kept), kept);
    const idx = (await db.query<{ indexname: string }>("select indexname from pg_indexes where tablename = 'product_cards_mv'")).rows.map((r) => r.indexname);
    assert.ok(!idx.includes("product_cards_mv_slug") && !idx.includes("product_cards_mv_store"));
    assert.equal(idx.length, 13);
  });
});

describe("slim data + cards", () => {
  before(async () => {
    // 600 approved products over 3 leaves, one offer each; one cross-store pair.
    await db.exec(`
      insert into products (slug, title, brand, category_id, image_url, images, specs, status, rating_count, created_at)
      select 'p-' || g, case when g % 50 = 0 then 'Steel Water Bottle 1 Litre ' || g else 'Gold Plated Jhumka Earrings ' || g end,
             case when g % 7 = 0 then 'Milton' else null end,
             (select id from categories where slug = (array['earrings','water-bottles','power-banks'])[1 + g % 3]),
             'https://img.example/' || g || '.jpg',
             case when g = 1 then array['https://img.example/1.jpg','https://x/2','https://x/3','https://x/4','https://x/5','https://x/6']
                  else array['https://img.example/' || g || '.jpg'] end,
             case when g = 2 then (select jsonb_object_agg('k' || i, repeat('v', 200)) from generate_series(1, 20) i) else '{"Material":"Brass"}'::jsonb end,
             'approved', g % 5, now() - (g || ' minutes')::interval
      from generate_series(1, 600) g;
      insert into offers (product_id, store_id, store_product_id, url, price, mrp, in_stock, last_checked_at)
      select id, 1 + (row_number() over (order by slug))::int % 4, slug, 'https://store/' || slug, 100 + (row_number() over (order by slug)) % 800, 1200, true, now()
      from products;
    `);
    await db.exec("refresh materialized view product_cards_mv; analyze products; analyze product_cards_mv;");
  });

  it("caps images at main + 3 extras and drops a lone copy of image_url", async () => {
    const r = await db.query<{ slug: string; n: number }>("select slug, cardinality(images) n from products where slug in ('p-1','p-3') order by slug");
    assert.deepEqual(r.rows.map((x) => [x.slug, x.n]), [["p-1", 4], ["p-3", 0]]);
    // New inserts are normalised by the trigger too.
    await db.exec("insert into products (slug, title, image_url, images, status) values ('p-new', 'New product title here', 'https://a/1', array['https://a/1'], 'pending')");
    assert.equal((await one<{ n: number }>("select cardinality(images) n from products where slug = 'p-new'")).n, 0);
  });

  it("caps specs at 12 keys and 120-char values", async () => {
    const s = await one<{ keys: number; maxlen: number }>(
      "select (select count(*) from jsonb_object_keys(specs))::int keys, (select max(char_length(value)) from jsonb_each_text(specs))::int maxlen from products where slug = 'p-2'");
    assert.equal(s.keys, 12);
    assert.equal(s.maxlen, 120);
    assert.deepEqual((await one<{ specs: unknown }>("select specs from products where slug = 'p-4'")).specs, { Material: "Brass" });
  });

  it("serves cards with display text, batch counts and the size helper", async () => {
    const c = await one<{ n: number; titled: number }>("select count(*)::int n, count(title)::int titled from product_cards_list");
    assert.equal(c.n, 600);
    assert.equal(c.titled, 600);
    const bySlug = await one<{ title: string; price: string }>("select title, price from product_cards_list where slug = 'p-50'");
    assert.match(bySlug.title, /Water Bottle/);
    const b = (await db.query<{ limit_price: number; product_count: string }>("select * from batch_counts")).rows;
    assert.equal(Number(b.at(-1)!.product_count), 600);
    assert.ok(Number((await one<{ mb: string }>("select db_size_mb() mb")).mb) > 0);
    assert.equal((await one<{ value: number }>("select value from settings where key = 'max_db_mb'")).value, 400);
  });

  it("anon card counts never touch products; search uses the products trigram/category indexes", async () => {
    await db.exec("set role anon");
    try {
      const count = await plan("select count(*) from product_cards_list where is_primary and price <= 999 and root_category_slug = 'jewellery'");
      assert.ok(!/products/.test(count), count);
      await db.exec("set enable_seqscan = off");
      const search = await plan(
        "select id, title from product_cards_list where is_primary and price <= 999 and (title ilike '%bottle%' or brand ilike '%bottle%' or category_id in (1)) order by price, id limit 32");
      assert.ok(!/Seq Scan/.test(search), search);
      // On 600 rows the planner prefers the partial products_category_idx as the "approved" filter. With live data it
      // picks a BitmapOr of title trgm + brand trgm + category (EXPLAIN ANALYZE on DB1, 2026-12-01: 12-66 ms vs 350 ms
      // for the old sequential scan of product_cards_mv). Here we check the plan stays index-only and products-driven.
      assert.match(search, /on products p/);
      const n = await one<{ n: number }>("select count(*)::int n from product_cards_list where is_primary and price <= 999 and (title ilike '%bottle%' or brand ilike '%bottle%')");
      assert.equal(n.n, 12);
    } finally {
      await db.exec("reset enable_seqscan; reset role");
    }
  });

  it("alerts queue and concurrent refresh still work on the lean mv", async () => {
    await db.exec("select refresh_product_cards();");
    await db.exec("select alerts_queue_due();");
    assert.equal((await one<{ n: number }>("select count(*)::int n from product_cards_mv")).n, 600);
  });
});
