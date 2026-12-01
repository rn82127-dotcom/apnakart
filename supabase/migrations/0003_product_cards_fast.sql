-- 0003: fast, indexed copy of product_cards for the web app (REQUIRED for a large catalogue).
--
-- Why: product_cards is a plain view. Every listing query recomputes the best offer, store counts and the
-- price-drop subquery for every product, so with a few thousand products anon reads already hit
-- Supabase's 3 s statement timeout (drop > 0 queries take > 8 s). A materialized view with indexes
-- makes listings, filters, pagination, price drops and discount sorting index-backed.
--
-- The web app detects product_cards_mv automatically (no deploy needed after applying this) and falls back
-- to the old view when it does not exist.
--
-- Freshness: refresh after each scrape run (scraper: `select public.refresh_product_cards()` via RPC)
-- and/or on a schedule with pg_cron (set up at the bottom, every 15 minutes).

drop materialized view if exists public.product_cards_mv;
create materialized view public.product_cards_mv as
select pc.*,
       case when pc.mrp > pc.price and pc.mrp > 0
            then round((1 - pc.price / pc.mrp) * 100)::int else 0 end as discount_pct
from public.product_cards pc;

create unique index product_cards_mv_id on public.product_cards_mv (id);
create index product_cards_mv_slug on public.product_cards_mv (slug);
create index product_cards_mv_root on public.product_cards_mv (root_category_slug, id);
create index product_cards_mv_cat on public.product_cards_mv (category_slug, id);
create index product_cards_mv_root_offer on public.product_cards_mv (root_category_slug, offer_id);
create index product_cards_mv_cat_offer on public.product_cards_mv (category_slug, offer_id);
create index product_cards_mv_price on public.product_cards_mv (price, id);
create index product_cards_mv_disc on public.product_cards_mv (discount_pct desc, price, id);
create index product_cards_mv_drop on public.product_cards_mv (drop desc, id) where drop > 0;
create index product_cards_mv_new on public.product_cards_mv (created_at desc, id);
create index product_cards_mv_rating on public.product_cards_mv (rating desc, rating_count desc, id);
create index product_cards_mv_store on public.product_cards_mv (store_slug);

grant select on public.product_cards_mv to anon, authenticated;

-- Refresh without blocking readers. SECURITY DEFINER so the scraper (service role) can call it via RPC.
create or replace function public.refresh_product_cards() returns void
language plpgsql security definer set search_path = public as $$
begin
  refresh materialized view concurrently public.product_cards_mv;
end $$;
revoke all on function public.refresh_product_cards() from public, anon, authenticated;
grant execute on function public.refresh_product_cards() to service_role;

-- Optional: refresh every 15 minutes with pg_cron (enable the extension in Supabase first if this fails).
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'refresh-product-cards';
  perform cron.schedule('refresh-product-cards', '*/15 * * * *', 'select public.refresh_product_cards()');
exception when others then
  raise notice 'pg_cron not available (%). Call public.refresh_product_cards() after each scrape instead.', sqlerrm;
end $$;
