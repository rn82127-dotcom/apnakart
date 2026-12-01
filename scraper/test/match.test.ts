/**
 * Cross-store matching rules (supabase/migrations/0006_match_groups.sql), tested against the real SQL in PGlite
 * (Postgres compiled to WebAssembly, with pg_trgm). Run: `npm test` in scraper/.
 */
import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";

const MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), "../../supabase/migrations");
let db: PGlite;

type F = { brand_key: string | null; core: string; norm: string; models: string[]; variant: string; colours: string[]; gender: string };
const features = async (title: string, brand: string | null = null) =>
  (await db.query<F>("select * from match_features($1, $2)", [title, brand])).rows[0];

/** Block equality (brand + size signature) and match_score, the same checks match_product applies. */
async function sameItem(a: [string, string | null, number], b: [string, string | null, number]) {
  const fa = await features(a[0], a[1]);
  const fb = await features(b[0], b[1]);
  if (!fa.brand_key || fa.brand_key !== fb.brand_key || fa.variant !== fb.variant) return false;
  const { rows } = await db.query<{ s: number | null }>(
    "select match_score($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) s",
    [fa.core, fa.norm, fa.models, fa.colours, fa.gender, a[2], fb.core, fb.norm, fb.models, fb.colours, fb.gender, b[2]],
  );
  return rows[0].s != null;
}

before(async () => {
  db = new PGlite({ extensions: { pg_trgm } });
  await db.exec("create role anon; create role authenticated; create role service_role; set check_function_bodies = off;");
  // 0007+ need pg_cron / postgres_fdw (not in PGlite); the matching rules live in 0006 and earlier.
  for (const f of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql") && f < "0007").sort())
    await db.exec(readFileSync(join(MIGRATIONS, f), "utf8").replace(/create extension if not exists pgcrypto;/g, ""));
});

describe("normalisation", () => {
  it("extracts brand, model, colour and strips feature noise", async () => {
    const f = await features("boAt Airdopes 141 Gen 2, 4 Mics ENx Tech,48H Battery,ASAP Charge,BT v5.4 Bluetooth", "boAt");
    assert.equal(f.brand_key, "boat");
    assert.deepEqual(f.models, ["141", "2", "gen"]);
    assert.equal(f.variant, "");
  });
  it("reads storage, pack, volume and length into the size signature", async () => {
    assert.equal((await features("Redmi 13C (Starfrost Black, 64GB, 4GB RAM)", "Redmi")).variant, "gb4 gb64");
    assert.equal((await features("Many More Pack of 6 Plastic Grocery Container - 900 ml Red", "Many More")).variant, "ml900 x6");
    assert.equal((await features("stuffcool Tug Type C to Type C 3.93 Feet (1.2M) Cable (White)", "Stuffcool")).variant, "cm120");
    assert.equal((await features("Livincy Onion Hair Oil Combo 100ml + 100ml", "Livincy")).variant, "ml100 x2");
  });
  it("treats generic first words as an unknown brand", async () => {
    assert.equal((await features("Generic Plastic Squeeze Bottle 750ml")).brand_key, null);
    assert.equal((await features("Women's Rayon Kurti")).brand_key, null);
  });
});

describe("same item across stores", () => {
  it("matches boAt Airdopes 141 listed differently on two stores", async () => {
    assert.ok(await sameItem(["boAt Airdopes 141 TWS Earbuds Black", "boAt", 999], ["boAt Airdopes 141 Bluetooth Truly Wireless Earbuds (Bold Black)", null, 1099]));
  });
  it("matches identical Flipkart/Shopsy titles of a distinctive product", async () => {
    assert.ok(await sameItem(["Wild Stone Edge Perfume for Men Eau de Parfum - 50 ml", "Wild Stone", 330], ["Wild Stone Edge Perfume for Men Eau de Parfum  -  50 ml", "Wild Stone", 336]));
  });
  it("does not match 64GB vs 128GB", async () => {
    assert.equal(await sameItem(["Redmi 13C (Starfrost Black, 64GB, 4GB RAM)", "Redmi", 899], ["Redmi 13C (Starfrost Black, 128GB, 4GB RAM)", "Redmi", 949]), false);
  });
  it("does not match pack of 2 vs a single", async () => {
    assert.equal(await sameItem(["Himalaya Purifying Neem Face Wash 200ml (Pack of 2)", "Himalaya", 448], ["Himalaya Purifying Neem Face Wash 200ml", "Himalaya", 230]), false);
  });
  it("does not match different colours", async () => {
    assert.equal(await sameItem(["boAt Airdopes 141 TWS Earbuds (Bold Black)", "boAt", 999], ["boAt Airdopes 141 TWS Earbuds (Pure White)", "boAt", 999]), false);
  });
  it("does not match different models or phone variants", async () => {
    assert.equal(await sameItem(["boAt Airdopes 141 TWS Earbuds", "boAt", 999], ["boAt Airdopes 141 Pro TWS Earbuds", "boAt", 999]), false);
    assert.equal(await sameItem(["LAYOUT KASE Samsung Galaxy A14 5G Back Cover", "LAYOUT KASE", 136], ["LAYOUT KASE Samsung Galaxy A14 Back Cover", "LAYOUT KASE", 136]), false);
  });
  it("does not match different designs or flavours of one brand", async () => {
    assert.equal(await sameItem(["iVBOX Rio-Spatter Induction Base Non-Stick Aluminium Tawa 30 cm", "iVBOX", 696], ["iVBOX Rio-Marble Induction Base Non-Stick Aluminium Tawa 30 cm", "iVBOX", 649]), false);
    assert.equal(await sameItem(["AKANSHA Nabaroop Lemon Face Wash", "AKANSHA", 115], ["AKANSHA Nabaroop Orange Face Wash", "AKANSHA", 156]), false);
  });
  it("does not match when prices are too far apart", async () => {
    assert.equal(await sameItem(["boAt Airdopes 141 TWS Earbuds", "boAt", 299], ["boAt Airdopes 141 TWS Earbuds", "boAt", 999]), false);
  });
});

describe("group assignment (match_product)", () => {
  it("groups listings from different stores, never two of one store, and honours unlink", async () => {
    await db.exec(`
      insert into categories (slug, name) values ('t-root', 'T Root');
      insert into products (id, slug, title, brand, category_id, status) values
        ('00000000-0000-0000-0000-000000000001', 't1', 'boAt Airdopes 141 TWS Earbuds Black', 'boAt', (select id from categories where slug='t-root'), 'approved'),
        ('00000000-0000-0000-0000-000000000002', 't2', 'boAt Airdopes 141 Bluetooth Truly Wireless Earbuds (Bold Black)', null, (select id from categories where slug='t-root'), 'approved'),
        ('00000000-0000-0000-0000-000000000003', 't3', 'boAt Airdopes 141 TWS Earbuds with Mic Black', 'boAt', (select id from categories where slug='t-root'), 'approved'),
        ('00000000-0000-0000-0000-000000000004', 't4', 'boAt Airdopes 141 TWS Earbuds (Black)', 'boAt', (select id from categories where slug='t-root'), 'approved');
      insert into offers (product_id, store_id, store_product_id, url, price) values
        ('00000000-0000-0000-0000-000000000001', 1, 'fk1', 'https://x', 999),
        ('00000000-0000-0000-0000-000000000002', 4, 'sd1', 'https://x', 999),
        ('00000000-0000-0000-0000-000000000003', 3, 'jm1', 'https://x', 989);`);
    const g = (await db.query<{ g: string | null }>("select match_product('00000000-0000-0000-0000-000000000001') g")).rows[0].g;
    assert.ok(g, "grouped");
    const members = (await db.query<{ id: string }>("select id from products where match_group_id = $1 order by id", [g])).rows.map((r) => r.id.slice(-1));
    assert.deepEqual(members, ["1", "2", "3"]);
    // product 4 is another Flipkart listing of the same title: it must not join (one listing per store).
    await db.exec(`insert into offers (product_id, store_id, store_product_id, url, price) values ('00000000-0000-0000-0000-000000000004', 1, 'fk2', 'https://x', 999)`);
    await db.query("select match_product('00000000-0000-0000-0000-000000000004')");
    assert.equal((await db.query<{ g: string | null }>("select match_group_id g from products where slug='t4'")).rows[0].g, null);
    // admin unlink keeps the product out; the rest of the group stays.
    assert.equal((await db.query<{ n: number }>("select match_unlink('00000000-0000-0000-0000-000000000003') n")).rows[0].n, 2);
    await db.query("select match_product('00000000-0000-0000-0000-000000000003')");
    const p3 = (await db.query<{ g: string | null; l: boolean }>("select match_group_id g, match_locked l from products where slug='t3'")).rows[0];
    assert.equal(p3.g, null);
    assert.equal(p3.l, true);
    // cards: one primary card per group with the group's lowest price and store count.
    const cards = (await db.query<{ slug: string; price: string; store_count: number; is_primary: boolean }>(
      "select slug, price, store_count, is_primary from product_cards where slug in ('t1','t2') order by slug")).rows;
    assert.equal(cards.length, 2);
    assert.equal(cards.filter((c) => c.is_primary).length, 1);
    for (const c of cards) {
      assert.equal(Number(c.price), 999);
      assert.equal(Number(c.store_count), 2);
    }
  });
});
