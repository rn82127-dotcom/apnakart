-- ApnaKart initial schema
-- Products ≤ ₹999 only, compared across Flipkart, Shopsy, JioMart, Snapdeal.
-- Public (anon) can read approved catalogue data; all writes go through the service role.

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------
-- Reference tables
-- ---------------------------------------------------------------------------

create table public.stores (
  id            smallserial primary key,
  slug          text not null unique,
  name          text not null,
  color         text,
  affiliate_tag text,              -- e.g. Cuelinks / store affiliate id
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

create table public.categories (
  id         smallserial primary key,
  slug       text not null unique,
  name       text not null,
  image_url  text,
  sort       smallint not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------

create table public.products (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique,
  title          text not null,
  brand          text,
  category_id    smallint references public.categories(id) on delete set null,
  image_url      text,
  images         text[] not null default '{}',
  specs          jsonb not null default '{}'::jsonb,   -- may include "colours": [{name, hex}]
  variant_key    text,                                  -- e.g. 'storage:64GB', 'colour:black'
  match_group_id uuid,                                  -- same product across stores / variants
  status         text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  popularity     integer not null default 0,
  rating         numeric(2,1),
  rating_count   integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index products_status_idx       on public.products (status);
create index products_category_idx     on public.products (category_id) where status = 'approved';
create index products_match_group_idx  on public.products (match_group_id);
create index products_popularity_idx   on public.products (popularity desc) where status = 'approved';
create index products_title_trgm_idx   on public.products using gin (title gin_trgm_ops);

create table public.offers (
  id               uuid primary key default gen_random_uuid(),
  product_id       uuid not null references public.products(id) on delete cascade,
  store_id         smallint not null references public.stores(id) on delete cascade,
  store_product_id text not null,                 -- store's own id (FSN, pid...)
  url              text not null,
  affiliate_url    text,
  price            numeric(10,2) not null check (price >= 0),
  mrp              numeric(10,2) check (mrp >= 0),
  in_stock         boolean not null default true,
  last_checked_at  timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  unique (store_id, store_product_id)
);

create index offers_product_idx on public.offers (product_id);
create index offers_price_idx   on public.offers (price) where in_stock;

create table public.price_history (
  id          bigserial primary key,
  offer_id    uuid not null references public.offers(id) on delete cascade,
  price       numeric(10,2) not null,
  recorded_at timestamptz not null default now()
);

create index price_history_offer_time_idx on public.price_history (offer_id, recorded_at desc);

-- Record history only when the price actually changes (or on first insert).
create or replace function public.offers_record_price()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.price is distinct from old.price then
    insert into public.price_history (offer_id, price, recorded_at) values (new.id, new.price, now());
  end if;
  return new;
end $$;

create trigger offers_price_history
after insert or update of price on public.offers
for each row execute function public.offers_record_price();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger products_touch before update on public.products
for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Coupons, alerts, clicks
-- ---------------------------------------------------------------------------

create table public.coupons (
  id           bigserial primary key,
  store_id     smallint not null references public.stores(id) on delete cascade,
  code         text,                               -- null = auto-applied / bank offer
  title        text not null,
  kind         text not null check (kind in ('flat', 'percent', 'cashback', 'bank')),
  value        numeric(10,2) not null,             -- ₹ for flat/cashback, % for percent/bank
  min_order    numeric(10,2) not null default 0,
  max_discount numeric(10,2),
  bank         text,
  valid_until  timestamptz,
  verified_at  timestamptz,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);

create index coupons_store_active_idx on public.coupons (store_id) where active;

create table public.alerts (
  id            uuid primary key default gen_random_uuid(),
  product_id    uuid not null references public.products(id) on delete cascade,
  target_price  numeric(10,2) not null check (target_price > 0),
  channels      text[] not null default '{push}' check (channels <@ array['push', 'whatsapp', 'email']::text[]),
  email         text,
  push_sub      jsonb,
  back_in_stock boolean not null default false,
  active        boolean not null default true,
  triggered_at  timestamptz,
  created_at    timestamptz not null default now()
);

create index alerts_product_active_idx on public.alerts (product_id) where active;

create table public.clicks (
  id          bigserial primary key,
  offer_id    uuid references public.offers(id) on delete set null,
  product_id  uuid references public.products(id) on delete set null,
  store_id    smallint references public.stores(id) on delete set null,
  referrer    text,
  user_agent  text,
  ip_hash     text,
  created_at  timestamptz not null default now()
);

create index clicks_created_idx on public.clicks (created_at desc);
create index clicks_offer_idx   on public.clicks (offer_id);

-- ---------------------------------------------------------------------------
-- Scraper bookkeeping + settings
-- ---------------------------------------------------------------------------

create table public.scrape_runs (
  id          bigserial primary key,
  store       text not null,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  fetched     integer not null default 0,
  failed      integer not null default 0,
  duplicates  integer not null default 0,
  status      text not null default 'running' check (status in ('running', 'ok', 'partial', 'failed')),
  error       text
);

create index scrape_runs_store_time_idx on public.scrape_runs (store, started_at desc);

create table public.settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Views (security_invoker so RLS of the caller applies)
-- ---------------------------------------------------------------------------

-- One row per product with its best in-stock offer ≤ ₹999.
create or replace view public.product_cards with (security_invoker = on) as
with best as (
  select distinct on (o.product_id)
         o.product_id, o.id as offer_id, o.price, o.mrp, o.store_id
  from public.offers o
  where o.in_stock and o.price <= 999
  order by o.product_id, o.price asc, o.last_checked_at desc
),
prev as (
  -- previous recorded price of the best offer (for "price drop")
  select b.offer_id,
         (select ph.price from public.price_history ph
           where ph.offer_id = b.offer_id
           order by ph.recorded_at desc, ph.id desc offset 1 limit 1) as prev_price
  from best b
)
select p.id, p.slug, p.title, p.brand, p.image_url, p.status, p.popularity,
       p.rating, p.rating_count, p.created_at,
       c.slug as category_slug, c.name as category_name,
       b.offer_id, b.price, coalesce(b.mrp, b.price) as mrp,
       s.slug as store_slug,
       greatest(coalesce(pr.prev_price - b.price, 0), 0) as drop,
       exists (select 1 from public.coupons cp
               where cp.store_id = b.store_id and cp.active and cp.min_order <= b.price
                 and (cp.valid_until is null or cp.valid_until > now())) as has_coupon
from public.products p
join best b on b.product_id = p.id
join public.stores s on s.id = b.store_id
left join public.categories c on c.id = p.category_id
left join prev pr on pr.offer_id = b.offer_id
where p.status = 'approved';

-- Product counts per Price Store batch (≤199 / ≤299 / ≤499 / ≤999).
create or replace view public.batch_counts with (security_invoker = on) as
select l.limit_price, count(pc.id) as product_count
from (values (199), (299), (499), (999)) as l(limit_price)
left join public.product_cards pc on pc.price <= l.limit_price
group by l.limit_price
order by l.limit_price;

-- ---------------------------------------------------------------------------
-- Row level security: public read on approved catalogue, writes = service role only
-- (the service role bypasses RLS, so no insert/update policies are defined).
-- ---------------------------------------------------------------------------

alter table public.stores        enable row level security;
alter table public.categories    enable row level security;
alter table public.products      enable row level security;
alter table public.offers        enable row level security;
alter table public.price_history enable row level security;
alter table public.coupons       enable row level security;
alter table public.alerts        enable row level security;
alter table public.clicks        enable row level security;
alter table public.scrape_runs   enable row level security;
alter table public.settings      enable row level security;

create policy "public read stores"     on public.stores     for select using (active);
create policy "public read categories" on public.categories for select using (true);
create policy "public read coupons"    on public.coupons    for select using (active);

create policy "public read approved products" on public.products
  for select using (status = 'approved');

create policy "public read offers of approved products" on public.offers
  for select using (exists (select 1 from public.products p where p.id = offers.product_id and p.status = 'approved'));

create policy "public read history of approved products" on public.price_history
  for select using (exists (
    select 1 from public.offers o join public.products p on p.id = o.product_id
    where o.id = price_history.offer_id and p.status = 'approved'));

-- alerts, clicks, scrape_runs, settings: no public policies (service role only).

grant select on public.product_cards, public.batch_counts to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Seed
-- ---------------------------------------------------------------------------

insert into public.stores (slug, name, color) values
  ('flipkart', 'Flipkart', '#2874F0'),
  ('shopsy',   'Shopsy',   '#7B2FF7'),
  ('jiomart',  'JioMart',  '#0B5BD3'),
  ('snapdeal', 'Snapdeal', '#E40046');

insert into public.categories (slug, name, image_url, sort) values
  ('earbuds',       'Earbuds',       '/img/cat-earbuds.jpg',       1),
  ('jewellery',     'Jewellery',     '/img/cat-jewellery.jpg',     2),
  ('fashion',       'Fashion',       '/img/cat-fashion.jpg',       3),
  ('kitchen',       'Kitchen',       '/img/cat-kitchen.jpg',       4),
  ('mobile-covers', 'Mobile Covers', '/img/cat-mobile-covers.jpg', 5),
  ('beauty',        'Beauty',        '/img/cat-beauty.jpg',        6),
  ('toys',          'Toys',          '/img/cat-toys.jpg',          7),
  ('home-decor',    'Home Decor',    '/img/cat-home-decor.jpg',    8),
  ('footwear',      'Footwear',      '/img/cat-footwear.jpg',      9),
  ('watches',       'Watches',       '/img/cat-watches.jpg',       10),
  ('bags',          'Bags',          '/img/cat-bags.jpg',          11),
  ('smartwatches',  'Smartwatches',  '/img/cat-smartwatches.jpg',  12);

insert into public.settings (key, value) values
  ('refresh_interval_minutes', '{"popular": 60, "others": 360}'),
  ('batch_limits',             '[199, 299, 499, 999]'),
  ('max_price',                '999'),
  ('scrape_limits',            '{"flipkart": 3000, "shopsy": 1500, "jiomart": 1500, "snapdeal": 800, "per_run_max_pages": 40}'),
  ('auto_approve',             '{"enabled": false, "min_rating": 4.0}');
