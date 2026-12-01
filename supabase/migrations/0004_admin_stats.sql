-- 0004: aggregate helpers for the admin panel (service role only) + popular-categories setting.
-- All functions are SECURITY DEFINER read-only aggregates; execute is granted to service_role only.

-- Dashboard counts: products by status, products by store × status, offers per store, failed runs.
create or replace function public.admin_overview() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'by_status', coalesce((select jsonb_object_agg(status, n) from (
        select status, count(*) n from products group by status) s), '{}'::jsonb),
    'by_store', coalesce((select jsonb_agg(jsonb_build_object('store', store, 'status', status, 'products', n) order by store, status) from (
        -- count(*) not count(distinct): offers are one per product per store in practice, and distinct
        -- made this the slowest part of the dashboard under scraper load.
        select st.slug store, p.status, count(*) n
        from offers o join products p on p.id = o.product_id join stores st on st.id = o.store_id
        group by st.slug, p.status) x), '[]'::jsonb),
    'offers_by_store', coalesce((select jsonb_object_agg(slug, n) from (
        select st.slug, count(*) n from offers o join stores st on st.id = o.store_id group by st.slug) y), '{}'::jsonb),
    'no_offer', (select count(*) from products p where not exists (select 1 from offers o where o.product_id = p.id)),
    'uncategorised', (select count(*) from products where category_id is null),
    'runs_failed_7d', (select count(*) from scrape_runs where status = 'failed' and started_at > now() - interval '7 days'),
    'runs_partial_7d', (select count(*) from scrape_runs where status = 'partial' and started_at > now() - interval '7 days'),
    'runs_running', (select count(*) from scrape_runs where status = 'running'),
    'clicks_7d', (select count(*) from clicks where created_at > now() - interval '7 days'),
    'live_cards', (select count(*) from product_cards_mv)
  );
$$;

-- Products per category (all statuses), for the category mapping screen.
create or replace function public.admin_category_counts()
returns table (category_id smallint, products bigint, approved bigint)
language sql stable security definer set search_path = public as $$
  select category_id, count(*), count(*) filter (where status = 'approved')
  from products where category_id is not null group by category_id;
$$;

-- Click analytics for the last p_days days (IST calendar days).
create or replace function public.admin_click_stats(p_days int default 7) returns jsonb
language sql stable security definer set search_path = public as $$
  with win as (
    select c.*, (c.created_at at time zone 'Asia/Kolkata')::date as d
    from clicks c
    where c.created_at >= ((now() at time zone 'Asia/Kolkata')::date - (greatest(p_days, 1) - 1)) at time zone 'Asia/Kolkata'
  ),
  days as (
    select generate_series((now() at time zone 'Asia/Kolkata')::date - (greatest(p_days, 1) - 1),
                           (now() at time zone 'Asia/Kolkata')::date, interval '1 day')::date as d
  )
  select jsonb_build_object(
    'total', (select count(*) from win),
    'prev_total', (select count(*) from clicks c
                   where c.created_at >= ((now() at time zone 'Asia/Kolkata')::date - (2 * greatest(p_days, 1) - 1)) at time zone 'Asia/Kolkata'
                     and c.created_at <  ((now() at time zone 'Asia/Kolkata')::date - (greatest(p_days, 1) - 1)) at time zone 'Asia/Kolkata'),
    'by_day', (select jsonb_agg(jsonb_build_object('date', to_char(days.d, 'YYYY-MM-DD'), 'count',
                 (select count(*) from win where win.d = days.d)) order by days.d) from days),
    'top_products', coalesce((select jsonb_agg(t) from (
        select p.id, p.slug, p.title, p.image_url as image, count(*) as clicks
        from win join products p on p.id = win.product_id
        group by p.id order by count(*) desc limit 15) t), '[]'::jsonb),
    'by_store', coalesce((select jsonb_agg(t) from (
        select coalesce(s.slug, 'unknown') as store, coalesce(s.name, 'Unknown') as name, count(*) as clicks
        from win left join stores s on s.id = win.store_id
        group by s.slug, s.name order by count(*) desc) t), '[]'::jsonb),
    'by_category', coalesce((select jsonb_agg(t) from (
        select coalesce(rc.slug, c.slug, 'uncategorised') as slug, coalesce(rc.name, c.name, 'Uncategorised') as name, count(*) as clicks
        from win left join products p on p.id = win.product_id
        left join categories c on c.id = p.category_id
        left join categories rc on rc.id = c.parent_id
        group by 1, 2 order by count(*) desc) t), '[]'::jsonb)
  );
$$;

revoke all on function public.admin_overview() from public, anon, authenticated;
revoke all on function public.admin_category_counts() from public, anon, authenticated;
revoke all on function public.admin_click_stats(int) from public, anon, authenticated;
grant execute on function public.admin_overview() to service_role;
grant execute on function public.admin_category_counts() to service_role;
grant execute on function public.admin_click_stats(int) to service_role;

-- Root categories refreshed on the "popular" interval (refresh_interval_minutes.popular).
insert into public.settings (key, value) values
  ('popular_categories', '["earbuds", "jewellery", "fashion", "mobile-covers"]')
on conflict (key) do nothing;

-- Non-blocking refresh for admin edits. refresh_product_cards() takes ~7 s on ~20k cards, close to the API's
-- 8 s statement timeout and the serverless function limit, so admin actions ask pg_cron to run it once,
-- a few seconds later, instead of waiting for it. Falls back to a direct refresh when pg_cron is missing.
create or replace function public.refresh_product_cards_once() returns void
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform cron.unschedule('refresh-product-cards-now');
  exception when others then null;
  end;
  perform public.refresh_product_cards();
end $$;

create or replace function public.request_product_cards_refresh() returns text
language plpgsql security definer set search_path = public as $$
begin
  perform cron.schedule('refresh-product-cards-now', '3 seconds', 'select public.refresh_product_cards_once()');
  return 'scheduled';
exception when others then
  perform public.refresh_product_cards();
  return 'refreshed';
end $$;

revoke all on function public.refresh_product_cards_once() from public, anon, authenticated;
revoke all on function public.request_product_cards_refresh() from public, anon, authenticated;
grant execute on function public.refresh_product_cards_once() to service_role;
grant execute on function public.request_product_cards_refresh() to service_role;

-- Admin product search/list: index-backed search on slug + brand (title already has a trigram index),
-- newest-first ordering, and exact store product id lookups.
create index if not exists products_slug_trgm_idx  on public.products using gin (slug gin_trgm_ops);
create index if not exists products_brand_trgm_idx on public.products using gin (brand gin_trgm_ops);
create index if not exists products_created_idx    on public.products (created_at desc, id);
create index if not exists products_status_created_idx on public.products (status, created_at desc);
create index if not exists offers_store_product_id_idx on public.offers (store_product_id);

-- True while a requested refresh is scheduled or any product_cards_mv refresh is still running.
create or replace function public.product_cards_refresh_pending() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from cron.job where jobname = 'refresh-product-cards-now')
      or exists (select 1 from pg_stat_activity
                 where state = 'active' and pid <> pg_backend_pid()
                   and (query ilike '%refresh_product_cards%' or query ilike 'refresh materialized view%product_cards_mv%'));
$$;
revoke all on function public.product_cards_refresh_pending() from public, anon, authenticated;
grant execute on function public.product_cards_refresh_pending() to service_role;
