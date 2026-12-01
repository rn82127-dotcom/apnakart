-- ApnaKart cold DB (DB2): price history, clicks, product views. Read/written from DB1 through postgres_fdw.
create table if not exists public.price_history (
  id          bigint primary key,
  offer_id    uuid not null,
  price       numeric(10,2) not null,
  recorded_at timestamptz not null default now()
);
create sequence if not exists public.price_history_id_seq owned by public.price_history.id;
alter table public.price_history alter column id set default nextval('public.price_history_id_seq');
create index if not exists price_history_offer_time_idx on public.price_history (offer_id, recorded_at desc);

create table if not exists public.clicks (
  id          bigserial primary key,
  offer_id    uuid,
  product_id  uuid,
  store_id    smallint,
  referrer    text,
  user_agent  text,
  ip_hash     text,
  created_at  timestamptz not null default now()
);
create index if not exists clicks_created_idx on public.clicks (created_at desc);
create index if not exists clicks_offer_idx   on public.clicks (offer_id);

create table if not exists public.product_views (
  id          bigserial primary key,
  product_id  uuid not null,
  ip_hash     text,
  user_agent  text,
  created_at  timestamptz not null default now()
);
create index if not exists product_views_created_idx on public.product_views (created_at desc);
create index if not exists product_views_product_idx on public.product_views (product_id, created_at desc);

-- Not exposed through the Data API: only DB1 (postgres_fdw as postgres) reads/writes these.
alter table public.price_history enable row level security;
alter table public.clicks        enable row level security;
alter table public.product_views enable row level security;
revoke all on public.price_history, public.clicks, public.product_views from anon, authenticated;

-- Keep one price per offer per day for rows older than p_days.
create or replace function public.compact_price_history(p_days int default 180)
returns int language plpgsql as $$
declare n int;
begin
  with ranked as (
    select id, row_number() over (partition by offer_id, (recorded_at at time zone 'Asia/Kolkata')::date order by recorded_at desc, id desc) rn
    from public.price_history where recorded_at < now() - make_interval(days => p_days)
  )
  delete from public.price_history ph using ranked r where ph.id = r.id and r.rn > 1;
  get diagnostics n = row_count;
  return n;
end $$;

create extension if not exists pg_cron;
do $$ begin
  perform cron.unschedule('compact-price-history') where exists (select 1 from cron.job where jobname = 'compact-price-history');
  perform cron.schedule('compact-price-history', '30 21 1 * *', 'select public.compact_price_history(180)');
  perform cron.unschedule('prune-product-views') where exists (select 1 from cron.job where jobname = 'prune-product-views');
  perform cron.schedule('prune-product-views', '45 21 * * *', $c$delete from public.product_views where created_at < now() - interval '30 days'$c$);
end $$;

-- Click logs: kept 12 months (privacy policy), then deleted. Added 2026-12-01.
select cron.schedule('prune-clicks', '15 22 2 * *', $$delete from public.clicks where created_at < now() - interval '12 months'$$);
