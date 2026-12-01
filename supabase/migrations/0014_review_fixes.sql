-- 0014: fixes from the code review (2026-12-01).

-- 1. New Supabase projects do not grant EXECUTE on our functions to service_role (0007/0009/0011/0013 revoke
--    from public). Without this, rate_limit_hit fails open and the alert worker cannot queue emails.
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant execute on functions to service_role;

-- 2. Price history is read server-side with the service role only; anon could scan the whole cold DB.
revoke select on public.price_history from anon, authenticated;

-- 3. Popularity: one point per IP per hour. user_agent was part of DISTINCT, so changing UA multiplied points.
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
  return n;
end $$;
revoke all on function public.compute_popularity() from public, anon, authenticated;
grant execute on function public.compute_popularity() to service_role;

-- 4. Back-in-stock: "out of stock" means every offer of the product says in_stock = false.
--    A stale price (scraper paused) is not out of stock, so no false "Back in stock" email.
create or replace function public.alerts_queue_due() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n_price int; n_stock int;
begin
  update alerts a set out_of_stock_seen = true
   where a.active and a.back_in_stock and not a.out_of_stock_seen
     and exists (select 1 from offers o where o.product_id = a.product_id)
     and not exists (select 1 from offers o where o.product_id = a.product_id and o.in_stock);

  with due as (
    select a.id, a.email, c.price
      from alerts a
      join alert_emails e on e.email = a.email and e.confirmed_at is not null and e.unsubscribed_at is null
      join product_cards_mv c on c.id = a.product_id
     where a.active and a.triggered_at is null and c.price <= a.target_price
  ), ins as (
    insert into alert_deliveries (alert_id, email, kind, price)
    select id, email, 'price', price from due
    on conflict do nothing
    returning alert_id
  )
  update alerts a set active = false, triggered_at = now() from ins where a.id = ins.alert_id;
  get diagnostics n_price = row_count;

  with due as (
    select a.id, a.email, c.price
      from alerts a
      join alert_emails e on e.email = a.email and e.confirmed_at is not null and e.unsubscribed_at is null
      join product_cards_mv c on c.id = a.product_id
     where a.active and a.back_in_stock and a.out_of_stock_seen
  ), ins as (
    insert into alert_deliveries (alert_id, email, kind, price)
    select id, email, 'back_in_stock', price from due
    on conflict do nothing
    returning alert_id
  )
  update alerts a set out_of_stock_seen = false from ins where a.id = ins.alert_id;
  get diagnostics n_stock = row_count;

  return jsonb_build_object('price', n_price, 'back_in_stock', n_stock);
end $$;
revoke all on function public.alerts_queue_due() from public, anon, authenticated;
grant execute on function public.alerts_queue_due() to service_role;

-- 5. Admin-edited titles are not overwritten by the scraper.
alter table public.products add column if not exists title_locked boolean not null default false;
