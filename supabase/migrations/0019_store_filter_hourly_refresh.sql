-- 0019: store filter on the card's shown store + lighter refresh schedule.
-- 1) A store filter now matches the store of the card's best offer (store_slug), so filtering by
--    Shopsy shows Shopsy cards instead of Flipkart cards that are also listed on Shopsy.
-- 2) product_cards_mv refresh took 20-120 s every 15 min and slowed every site query while it ran;
--    run it hourly instead (pages revalidate hourly too).

create index if not exists product_cards_mv_store_slug on public.product_cards_mv (store_slug, root_category_slug);

create or replace function public._cards_from_where(
  p_stores text[], p_leafs text[], p_rate numeric, p_drop boolean, p_coupon boolean,
  p_disc numeric, p_tokens text[], p_tokcats text[]
) returns text language plpgsql immutable as $$
declare
  w text := 'm.price <= $1 and coalesce(m.is_primary, true)';
  j text := '';
  i int;
begin
  if p_stores is not null then w := w || ' and m.store_slug = any($2)'; end if;
  if p_leafs is not null then w := w || ' and m.category_slug = any($3)'; end if;
  if p_rate is not null then w := w || ' and m.rating >= $4'; end if;
  if coalesce(p_drop, false) then w := w || ' and m.drop > 0'; end if;
  if coalesce(p_coupon, false) then w := w || ' and m.has_coupon'; end if;
  if p_disc is not null then w := w || ' and m.discount_pct >= $5'; end if;
  if p_tokens is not null and array_length(p_tokens, 1) > 0 then
    j := ' join public.products p on p.id = m.id and p.status = ''approved''';
    for i in 1 .. array_length(p_tokens, 1) loop
      w := w || format(' and (p.title ilike ''%%'' || $6[%1$s] || ''%%'' or p.brand ilike ''%%'' || $6[%1$s] || ''%%''', i);
      if coalesce(p_tokcats[i], '') <> '' then
        w := w || format(' or p.category_id = any(string_to_array($7[%s], '','')::int[])', i);
      end if;
      w := w || ')';
    end loop;
  end if;
  return ' from public.product_cards_mv m' || j || ' where ' || w;
end $$;

do $$ begin
  perform cron.unschedule('refresh-product-cards');
exception when others then null;
end $$;
select cron.schedule('refresh-product-cards', '50 * * * *', 'select public.refresh_product_cards()');
