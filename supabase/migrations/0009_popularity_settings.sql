-- 0009: product views, popularity from 7-day clicks + views (bot-filtered, deduped), rule-based auto-approve setting,
-- refresh gate state for the scraper.

create table if not exists public.product_views (
  id          bigint generated always as identity primary key,
  product_id  uuid not null references public.products(id) on delete cascade,
  ip_hash     text,
  user_agent  text,
  created_at  timestamptz not null default now()
);
create index if not exists product_views_created_idx on public.product_views (created_at desc);
create index if not exists product_views_product_idx on public.product_views (product_id, created_at desc);
alter table public.product_views enable row level security; -- service role only

create or replace function public.is_bot_ua(ua text) returns boolean language sql immutable as $$
  select ua is null or ua = '' or ua ~* '(bot|crawl|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegram|preview|headless|python|curl|wget|httpclient|axios|node-fetch|go-http|java/|okhttp|scrapy|lighthouse|pingdom|uptime|monitor)'
$$;

-- popularity = 3 × clicks + 1 × views over 7 days, counting at most 1 per IP per offer (clicks) / product (views) per hour.
create or replace function public.compute_popularity() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with c as (
    select product_id, count(*) * 3 as pts from (
      select distinct product_id, offer_id, ip_hash, date_trunc('hour', created_at)
        from clicks
       where created_at > now() - interval '7 days' and product_id is not null and not is_bot_ua(user_agent)
    ) d group by product_id
  ), v as (
    select product_id, count(*) as pts from (
      select distinct product_id, ip_hash, date_trunc('hour', created_at)
        from product_views
       where created_at > now() - interval '7 days' and not is_bot_ua(user_agent)
    ) d group by product_id
  ), s as (
    select coalesce(c.product_id, v.product_id) as product_id, coalesce(c.pts, 0) + coalesce(v.pts, 0) as score
      from c full join v on v.product_id = c.product_id
  )
  update products p set popularity = coalesce(s.score, 0)
    from products p2 left join s on s.product_id = p2.id
   where p.id = p2.id and p.popularity is distinct from coalesce(s.score, 0);
  get diagnostics n = row_count;
  delete from product_views where created_at < now() - interval '30 days';
  return n;
end $$;
revoke all on function public.compute_popularity() from public, anon, authenticated;

create index if not exists product_cards_mv_pop on public.product_cards_mv (popularity desc, id);

do $$
begin
  perform cron.schedule('compute-popularity', '7 * * * *', 'select public.compute_popularity()');
exception when others then
  raise notice 'pg_cron not available (%). Call public.compute_popularity() hourly instead.', sqlerrm;
end $$;

-- Rule-based auto-approve (ratings are null on search pages, so a rating rule approved nothing).
-- Enabled to keep today's behaviour (the refresh runs with AUTO_APPROVE=1), now with the rule applied.
update public.settings
   set value = jsonb_build_object('enabled', true, 'rule', 'basic', 'max_price', 999, 'min_title_length', 16, 'require_image', true, 'require_category', true),
       updated_at = now()
 where key = 'auto_approve';
