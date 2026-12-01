-- 0016: slim DB1 so the free 500 MB plan holds ~1.2 lakh products and stays fast.
-- Safe on live and idempotent (re-running changes nothing once applied). Run it as ONE script (SQL editor or psql).
--
-- DEPLOY THE WEB APP (web/lib/data.ts from the same commit) BEFORE running this file. The new web code reads
-- product_cards_list when it exists and the old wide product_cards_mv when it does not, so it works before and after.
-- The OLD web code reads title/slug/image_url from product_cards_mv and breaks once this file has run.
--
-- ============================================================================================================
-- Size per product (measured on live DB1 2026-12-01: 68,545 products, 69,379 offers, 68,294 cards, DB 223 MB)
-- ------------------------------------------------------------------------------------------------------------
--                       before (measured)                          after (estimated from live column sizes)
-- product_cards_mv      517 B row; heap 34.8 + idx 47.9 = 82.8 MB  199 B row; heap ~13.6 + idx ~39.7 = ~53 MB
-- products              593 B row; heap 40.1 + idx 41.0 = 81.1 MB  ~440 B row; heap ~29.8 + idx ~40.1 = ~70 MB
-- offers                heap 16.4 + idx 13.7          = 30.2 MB    heap 16.4 (+10% fillfactor) + idx ~7.8 = ~26 MB
-- product_match         heap 12.8 + idx 3.5           = 16.4 MB    unchanged
-- per product           ~3.07 KB                                    ~2.42 KB  (plus ~13 MB fixed: auth, cron, small tables)
-- Capacity at the scraper size guard (max_db_mb = 400) with ~15% steady-state bloat: ~1.3 lakh products by disk;
-- RAM (224 MB shared_buffers on the free Nano instance) is the tighter limit for speed: ~1.2 lakh (HANDOFF "2 lakh plan").
-- ============================================================================================================
--
-- What it does
--  1. products.images keeps at most 4 URLs (the main image + 3 extras) and is stored EMPTY when it only repeats
--     image_url (true for every live row: 165 B -> 16 B). The product page already shows [image_url] when images is
--     empty. specs keeps at most 12 keys, string values <= 120 chars, colours <= 12. A trigger keeps both caps for
--     every writer (scraper, CSV import, admin).
--  2. Drops indexes no query needs (each justified below). Every listing / category / search / sort query keeps its
--     index.
--  3. product_cards_mv becomes lean: only the columns used to filter, sort, count and price a card. The display text
--     (slug, title, brand, image) comes from products through the view product_cards_list (join on the primary key,
--     ~32 rows per page). Search becomes index-backed through the products trigram indexes (it was a sequential scan
--     of the whole mv: 350 ms on 68k cards; now ~15-60 ms).
--  4. batch_counts reads product_cards_mv instead of the slow product_cards view.
--  5. db_size_mb() + settings.max_db_mb = 400 for the scraper size guard. pg_cron history pruned after 7 days.
--  6. offers fillfactor 90 (with offers_last_checked_idx and offers_price_idx gone, the hourly "still the same price"
--     update is a HOT update: no index writes, no index bloat).
-- Then run supabase/maintenance/vacuum_db1.sql to give the freed space back.

set statement_timeout = '15min';

-- ------------------------------------------------------------------------------------------------------------
-- 1. images / specs caps
-- ------------------------------------------------------------------------------------------------------------

-- At most 12 keys ("colours" first), string values cut to 120 chars, colours to 12 entries. Pure, idempotent.
create or replace function public.slim_specs(s jsonb) returns jsonb
language sql immutable parallel safe as $$
  select case when s is null or jsonb_typeof(s) <> 'object' then '{}'::jsonb
    else coalesce((
      select jsonb_object_agg(k, v) from (
        select e.key as k,
               case when jsonb_typeof(e.value) = 'string' and char_length(e.value #>> '{}') > 120
                      then to_jsonb(left(e.value #>> '{}', 119) || '…')
                    when e.key = 'colours' and jsonb_typeof(e.value) = 'array' and jsonb_array_length(e.value) > 12
                      then (select jsonb_agg(x.e order by x.i) from jsonb_array_elements(e.value) with ordinality x(e, i) where x.i <= 12)
                    else e.value end as v
        from jsonb_each(s) e
        order by (e.key = 'colours') desc, e.key
        limit 12) t), '{}'::jsonb) end
$$;

-- Main image + up to 3 extras; empty when it only repeats image_url.
create or replace function public.slim_images(imgs text[], main text) returns text[]
language sql immutable parallel safe as $$
  select case when imgs is null then '{}'::text[]
              when cardinality(imgs) = 1 and imgs[1] is not distinct from main then '{}'::text[]
              when cardinality(imgs) > 4 then imgs[1:4]
              else imgs end
$$;

create or replace function public.products_slim() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.images is distinct from old.images or new.image_url is distinct from old.image_url then
    new.images := public.slim_images(new.images, new.image_url);
  end if;
  if tg_op = 'INSERT' or new.specs is distinct from old.specs then
    new.specs := public.slim_specs(new.specs);
  end if;
  return new;
end $$;

drop trigger if exists products_slim on public.products;
create trigger products_slim before insert or update of images, image_url, specs on public.products
for each row execute function public.products_slim();

-- Backfill existing rows (only rows that change; a re-run touches nothing). updated_at is left alone: the listing
-- did not change, so sitemap lastmod stays honest.
alter table public.products disable trigger products_touch;
update public.products
   set images = public.slim_images(images, image_url)
 where images is distinct from public.slim_images(images, image_url);
update public.products
   set specs = public.slim_specs(specs)
 where pg_column_size(specs) > 120 and specs is distinct from public.slim_specs(specs);
alter table public.products enable trigger products_touch;

-- ------------------------------------------------------------------------------------------------------------
-- 2. indexes no query needs (web/lib/*.ts, web/app/**, scraper/src/**, every SQL function checked 2026-12-01)
-- ------------------------------------------------------------------------------------------------------------
-- products_status_idx (status): redundant, products_status_created_idx (status, created_at desc) has the same
--   leading column and serves every status filter/count (admin dashboard, approval queue, pendingCount).
drop index if exists public.products_status_idx;
-- products_popularity_idx (popularity desc where approved): nothing orders or filters products by popularity; the
--   "Popular" sort reads product_cards_mv_pop. Dropping it also lets compute_popularity's hourly update be HOT.
drop index if exists public.products_popularity_idx;
-- offers_price_idx (price where in_stock): no query looks offers up by price range (cards are priced from the mv;
--   product_cards scans all live offers anyway). 0 scans on live.
drop index if exists public.offers_price_idx;
-- offers_store_product_id_idx (store_product_id): redundant with unique (store_id, store_product_id). The two admin
--   lookups without a store now pass store_id = any(all store ids) (web/lib/admin.ts, app/admin/import/actions.ts),
--   which the unique index serves. 0 scans on live.
drop index if exists public.offers_store_product_id_idx;
-- offers_last_checked_idx (last_checked_at): only the hourly verify job (oldest 60 in-stock offers) and the mv
--   refresh (keeps ~100% of offers, so it scans anyway) used it; neither is user-facing. Without it, the hourly
--   re-check that only moves last_checked_at is a HOT update instead of writing 4 index entries per offer.
drop index if exists public.offers_last_checked_idx;
alter table public.offers set (fillfactor = 90);
-- product_cards_mv_slug / product_cards_mv_store: gone with the old mv below (slug lookups use products_slug_key
--   through product_cards_list; store filters use the store_slugs GIN index).
-- Kept on purpose: products_title_trgm_idx + products_brand_trgm_idx (site search, now index-backed),
--   products_category_idx (search by category name), products_created_idx / products_status_created_idx (admin lists),
--   offers_product_idx, all remaining product_cards_mv indexes (listing, category, mixed feed, every sort).

-- ------------------------------------------------------------------------------------------------------------
-- 3. lean product_cards_mv + product_cards_list
-- ------------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.product_cards_mv') is null
     or exists (select 1 from pg_attribute where attrelid = 'public.product_cards_mv'::regclass and attname = 'title' and not attisdropped) then
    drop materialized view if exists public.product_cards_mv cascade;   -- also drops batch_counts/product_cards_list if they point at it
    create materialized view public.product_cards_mv as
    select pc.id, pc.price, pc.mrp,
           case when pc.mrp > pc.price and pc.mrp > 0 then round((1 - pc.price / pc.mrp) * 100)::int else 0 end as discount_pct,
           pc.drop, pc.popularity, pc.rating, pc.rating_count, pc.created_at,
           pc.category_slug, pc.root_category_slug,
           pc.offer_id, pc.store_slug, pc.store_count, pc.store_slugs, pc.has_coupon,
           pc.match_group_id, pc.group_size, pc.is_primary
    from public.product_cards pc;
  end if;
end $$;

create unique index if not exists product_cards_mv_id on public.product_cards_mv (id);                 -- refresh concurrently, by-id reads
create index if not exists product_cards_mv_root on public.product_cards_mv (root_category_slug, id);    -- mixed feed (daily id order)
create index if not exists product_cards_mv_cat on public.product_cards_mv (category_slug, id);
create index if not exists product_cards_mv_root_offer on public.product_cards_mv (root_category_slug, offer_id); -- mixed feed (offer_id order)
create index if not exists product_cards_mv_cat_offer on public.product_cards_mv (category_slug, offer_id);
create index if not exists product_cards_mv_price on public.product_cards_mv (price, id);               -- sort low
create index if not exists product_cards_mv_disc on public.product_cards_mv (discount_pct desc, price, id);
create index if not exists product_cards_mv_drop on public.product_cards_mv (drop desc, id) where drop > 0;
create index if not exists product_cards_mv_new on public.product_cards_mv (created_at desc, id);
create index if not exists product_cards_mv_rating on public.product_cards_mv (rating desc, rating_count desc, id);
create index if not exists product_cards_mv_pop on public.product_cards_mv (popularity desc, id);
create index if not exists product_cards_mv_group on public.product_cards_mv (match_group_id) where match_group_id is not null;
create index if not exists product_cards_mv_store_slugs on public.product_cards_mv using gin (store_slugs);

-- Cards with their display text. LEFT JOIN on the primary key: a query that only filters/sorts/counts mv columns never
-- touches products (the planner removes the join); one that searches title/brand/category uses the products indexes.
-- p.status = 'approved' in the join lets the planner use products_category_idx (partial) and matches the RLS policy.
create or replace view public.product_cards_list with (security_invoker = on) as
select m.id, p.slug, p.title, p.brand, p.image_url, p.category_id,
       m.price, m.mrp, m.discount_pct, m.drop, m.popularity, m.rating, m.rating_count, m.created_at,
       m.category_slug, m.root_category_slug, m.offer_id, m.store_slug, m.store_count, m.store_slugs, m.has_coupon,
       m.match_group_id, m.group_size, m.is_primary
from public.product_cards_mv m
left join public.products p on p.id = m.id and p.status = 'approved';

-- Same columns as before; one indexed mv scan instead of evaluating product_cards (1.6 s on 68k).
create or replace view public.batch_counts with (security_invoker = on) as
select l.limit_price, count(pc.id) as product_count
from (values (199), (299), (499), (999)) as l(limit_price)
left join public.product_cards_mv pc on pc.price <= l.limit_price and pc.is_primary
group by l.limit_price
order by l.limit_price;

grant select on public.product_cards_mv, public.product_cards_list, public.batch_counts to anon, authenticated;
grant all on public.product_cards_mv, public.product_cards_list, public.batch_counts to service_role;

-- ------------------------------------------------------------------------------------------------------------
-- 5. size guard + housekeeping
-- ------------------------------------------------------------------------------------------------------------
-- Database size in MB as Supabase counts it for the 500 MB free limit (includes free space inside files).
create or replace function public.db_size_mb() returns numeric
language sql stable security definer set search_path = public as $$
  select round(pg_database_size(current_database()) / 1048576.0, 1)
$$;
revoke all on function public.db_size_mb() from public, anon, authenticated;
grant execute on function public.db_size_mb() to service_role;

-- Above this the scraper only refreshes existing offers and adds no new products (scraper/src/lib/settings.ts).
insert into public.settings (key, value) values ('max_db_mb', '400'::jsonb) on conflict (key) do nothing;

do $$
begin
  perform cron.unschedule('prune-cron-history') where exists (select 1 from cron.job where jobname = 'prune-cron-history');
  perform cron.schedule('prune-cron-history', '20 21 * * *',
    $c$delete from cron.job_run_details where end_time < now() - interval '7 days'$c$);   -- 02:50 IST
exception when others then
  raise notice 'pg_cron not available (%): skip pruning cron history.', sqlerrm;
end $$;

analyze public.product_cards_mv;
analyze public.products;
analyze public.offers;
reset statement_timeout;
