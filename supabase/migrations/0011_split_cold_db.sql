-- Replace __DB2_PASSWORD__ with the cold DB password before running (never commit the real value).
-- 0011: two-database layout. DB1 (this DB) keeps products, offers, matching, categories, coupons, settings, admin.
-- DB2 ("cold") keeps price_history, clicks and product_views. DB1 reaches them through postgres_fdw foreign
-- tables with the same names, so app code and SQL keep working. Price drops now come from offers.prev_price
-- (kept locally), and price changes are queued locally and moved to DB2 every 5 minutes by pg_cron.

-- Columns that existed live but were missing from earlier migrations.
alter table public.products add column if not exists description text;
alter table public.products add column if not exists specs_status text;
alter table public.products add column if not exists highlights jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists specs_fetched_at timestamptz;
alter table public.coupons  add column if not exists last_seen_at timestamptz;
alter table public.coupons  add column if not exists details text;
alter table public.coupons  add column if not exists source_key text;

-- Space: admin search on slug does not need its own trigram index (title + brand stay indexed).
drop index if exists public.products_slug_trgm_idx;

-- Price-drop data lives on the offer itself.
alter table public.offers add column if not exists prev_price numeric(10,2);
alter table public.offers add column if not exists price_changed_at timestamptz;
create index if not exists offers_price_changed_idx on public.offers (price_changed_at desc) where prev_price is not null;

create table if not exists public.price_history_queue (
  id          bigserial primary key,
  offer_id    uuid not null,
  price       numeric(10,2) not null,
  recorded_at timestamptz not null default now()
);
alter table public.price_history_queue enable row level security;

create or replace function public.offers_track_price()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.price_changed_at := coalesce(new.price_changed_at, now());
  elsif new.price is distinct from old.price then
    new.prev_price := old.price;
    new.price_changed_at := now();
  end if;
  return new;
end $$;
drop trigger if exists offers_track_price on public.offers;
create trigger offers_track_price before insert or update of price on public.offers
for each row execute function public.offers_track_price();

create or replace function public.offers_record_price()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.price is distinct from old.price then
    insert into public.price_history_queue (offer_id, price, recorded_at) values (new.id, new.price, now());
  end if;
  return new;
end $$;

-- Product cards view: same columns, drop logic reads offers.prev_price instead of price_history.
create or replace view public.product_cards with (security_invoker = on) as
 WITH cfg AS (
         SELECT now() - make_interval(hours => public.setting_num('freshness', 'stale_hours', 72)::int) AS fresh_after,
                now() - make_interval(hours => public.setting_num('price_drops', 'window_hours', 48)::int) AS drop_after,
                public.setting_num('price_drops', 'min_pct', 5) AS drop_min_pct
        ), live AS (
         SELECT o.id AS offer_id, o.product_id, o.price, o.mrp, o.store_id, o.last_checked_at,
            o.prev_price, o.price_changed_at,
            COALESCE(p_1.match_group_id, p_1.id) AS gkey
           FROM offers o
             JOIN products p_1 ON p_1.id = o.product_id
             CROSS JOIN cfg
          WHERE o.in_stock AND o.price <= 999::numeric AND p_1.status = 'approved'::text
            AND o.last_checked_at >= cfg.fresh_after
        ), best AS (
         SELECT DISTINCT ON (l.gkey) l.gkey, l.offer_id, l.price, l.mrp, l.store_id, l.prev_price, l.price_changed_at
           FROM live l
          ORDER BY l.gkey, l.price, l.last_checked_at DESC
        ), grp AS (
         SELECT l.gkey, count(DISTINCT l.store_id) AS store_count, count(DISTINCT l.product_id) AS group_size,
            array_agg(DISTINCT s_1.slug ORDER BY s_1.slug) AS store_slugs
           FROM live l JOIN stores s_1 ON s_1.id = l.store_id
          GROUP BY l.gkey
        ), prim AS (
         SELECT DISTINCT ON (p_1.match_group_id) p_1.match_group_id, p_1.id
           FROM products p_1
          WHERE p_1.match_group_id IS NOT NULL AND p_1.status = 'approved'::text
          ORDER BY p_1.match_group_id, p_1.rating_count DESC, p_1.created_at, p_1.id
        )
 SELECT p.id, p.slug, p.title, p.brand, p.image_url, p.status, p.popularity, p.rating, p.rating_count, p.created_at,
    c.slug AS category_slug, c.name AS category_name,
    COALESCE(rc.slug, c.slug) AS root_category_slug, COALESCE(rc.name, c.name) AS root_category_name,
    b.offer_id, b.price, COALESCE(b.mrp, b.price) AS mrp, s.slug AS store_slug,
    COALESCE(g.store_count, 1::bigint) AS store_count,
    CASE WHEN b.price_changed_at >= cfg.drop_after AND b.prev_price > b.price
              AND (b.prev_price - b.price) * 100 >= cfg.drop_min_pct * b.prev_price
         THEN b.prev_price - b.price ELSE 0::numeric END AS drop,
    (EXISTS ( SELECT 1 FROM coupons cp
          WHERE cp.store_id = b.store_id AND cp.active AND cp.min_order <= b.price AND (cp.source = 'admin'::text OR cp.code IS NOT NULL) AND (cp.valid_until IS NULL OR cp.valid_until > now()))) AS has_coupon,
    p.match_group_id, COALESCE(g.group_size, 1::bigint) AS group_size,
    p.match_group_id IS NULL OR pm.id = p.id AS is_primary,
    COALESCE(g.store_slugs, ARRAY[s.slug]) AS store_slugs
   FROM products p
     JOIN best b ON b.gkey = COALESCE(p.match_group_id, p.id)
     JOIN stores s ON s.id = b.store_id
     CROSS JOIN cfg
     LEFT JOIN grp g ON g.gkey = b.gkey
     LEFT JOIN prim pm ON pm.match_group_id = p.match_group_id
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN categories rc ON rc.id = c.parent_id
  WHERE p.status = 'approved'::text;

-- Move the three cold tables to DB2.
create extension if not exists postgres_fdw;
drop server if exists cold_db cascade;
create server cold_db foreign data wrapper postgres_fdw
  options (host 'aws-1-ap-south-1.pooler.supabase.com', port '5432', dbname 'postgres',
           fetch_size '2000', batch_size '500', use_remote_estimate 'false');
create user mapping for public server cold_db
  options (user 'postgres.nulczaipxikebwfrzevy', password '__DB2_PASSWORD__');

drop table if exists public.price_history cascade;
drop table if exists public.clicks cascade;
drop table if exists public.product_views cascade;

-- No id column here: DB2 fills ids itself.
create foreign table public.price_history (
  offer_id uuid not null, price numeric(10,2) not null, recorded_at timestamptz not null default now()
) server cold_db options (schema_name 'public', table_name 'price_history');
create foreign table public.clicks (
  offer_id uuid, product_id uuid, store_id smallint, referrer text, user_agent text, ip_hash text,
  created_at timestamptz not null default now()
) server cold_db options (schema_name 'public', table_name 'clicks');
create foreign table public.product_views (
  product_id uuid not null, ip_hash text, user_agent text, created_at timestamptz not null default now()
) server cold_db options (schema_name 'public', table_name 'product_views');

revoke all on public.price_history, public.clicks, public.product_views from anon, authenticated;
grant select on public.price_history to anon, authenticated;
grant all on public.price_history, public.clicks, public.product_views to service_role;
grant usage on foreign server cold_db to service_role, anon, authenticated;

create or replace function public.flush_price_history() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with moved as (
    delete from public.price_history_queue q
     where q.id in (select id from public.price_history_queue order by id limit 20000)
    returning q.offer_id, q.price, q.recorded_at
  )
  insert into public.price_history (offer_id, price, recorded_at) select offer_id, price, recorded_at from moved;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.flush_price_history() from public, anon, authenticated;

-- Popularity: same score; the 30-day view prune now runs inside DB2.
create or replace function public.compute_popularity() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with c as (
    select product_id, count(*) * 3 as pts from (
      select distinct product_id, offer_id, ip_hash, date_trunc('hour', created_at), user_agent
        from clicks
       where created_at > now() - interval '7 days' and product_id is not null
    ) d where not is_bot_ua(user_agent) group by product_id
  ), v as (
    select product_id, count(*) as pts from (
      select distinct product_id, ip_hash, date_trunc('hour', created_at), user_agent
        from product_views
       where created_at > now() - interval '7 days'
    ) d where not is_bot_ua(user_agent) group by product_id
  ), s as (
    select coalesce(c.product_id, v.product_id) as product_id, coalesce(c.pts, 0) + coalesce(v.pts, 0) as score
      from c full join v on v.product_id = c.product_id
  )
  update products p set popularity = coalesce(s.score, 0)
    from products p2 left join s on s.product_id = p2.id
   where p.id = p2.id and p.popularity is distinct from coalesce(s.score, 0);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.compute_popularity() from public, anon, authenticated;

drop function if exists public.compact_price_history(int);
do $$ begin
  perform cron.unschedule('compact-price-history') where exists (select 1 from cron.job where jobname = 'compact-price-history');
  perform cron.unschedule('flush-price-history') where exists (select 1 from cron.job where jobname = 'flush-price-history');
  perform cron.schedule('flush-price-history', '*/5 * * * *', 'select public.flush_price_history()');
end $$;
