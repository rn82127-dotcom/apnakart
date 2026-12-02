-- 0017: one-call listing helpers.
-- The mixed (round-robin) feed used to send one count + one rows query per category group
-- (~26 HTTP calls per page). Cloudflare Workers free allows only 50 sub-requests per request,
-- so store filters / "Load more" came back empty there. These two functions do the same work
-- in 2 calls. Filters mirror applyFilters() in web/lib/data.ts.

-- Shared filter. p_tokens[i] must match title/brand, or the product's category id must be in
-- p_tokcats[i] (comma separated ids, may be empty).
create or replace function public._card_match(
  m public.product_cards_mv, p_title text, p_brand text, p_category_id bigint,
  p_max numeric, p_stores text[], p_leafs text[], p_rate numeric, p_drop boolean,
  p_coupon boolean, p_disc numeric, p_tokens text[], p_tokcats text[]
) returns boolean language sql stable as $$
  select m.price <= p_max
     and coalesce(m.is_primary, true)
     and (p_stores is null or m.store_slugs && p_stores)
     and (p_leafs is null or m.category_slug = any(p_leafs))
     and (p_rate is null or m.rating >= p_rate)
     and (not coalesce(p_drop, false) or m.drop > 0)
     and (not coalesce(p_coupon, false) or m.has_coupon)
     and (p_disc is null or m.discount_pct >= p_disc)
     and (p_tokens is null or not exists (
       select 1 from unnest(p_tokens, coalesce(p_tokcats, array[]::text[])) as u(t, c)
       where u.t is not null
         and not (coalesce(p_title, '') ilike '%' || u.t || '%'
               or coalesce(p_brand, '') ilike '%' || u.t || '%'
               or (coalesce(u.c, '') <> '' and p_category_id::text = any(string_to_array(u.c, ','))))
     ))
$$;

-- Count per group (root_category_slug or category_slug).
create or replace function public.cards_group_counts(
  p_col text, p_max numeric, p_stores text[] default null, p_leafs text[] default null,
  p_rate numeric default null, p_drop boolean default false, p_coupon boolean default false,
  p_disc numeric default null, p_tokens text[] default null, p_tokcats text[] default null
) returns table(k text, c bigint) language plpgsql stable as $$
begin
  if p_tokens is null then
    return query
      select case when p_col = 'category_slug' then m.category_slug else m.root_category_slug end, count(*)
      from public.product_cards_mv m
      where public._card_match(m, null, null, null, p_max, p_stores, p_leafs, p_rate, p_drop, p_coupon, p_disc, null, null)
      group by 1;
  else
    return query
      select case when p_col = 'category_slug' then m.category_slug else m.root_category_slug end, count(*)
      from public.product_cards_mv m join public.products p on p.id = m.id and p.status = 'approved'
      where public._card_match(m, p.title, p.brand, p.category_id, p_max, p_stores, p_leafs, p_rate, p_drop, p_coupon, p_disc, p_tokens, p_tokcats)
      group by 1;
  end if;
end $$;

-- Rows for several (group, from, to) windows in one call.
-- p_specs: [{"gk": "fashion" | null, "a": 0, "b": 3}, ...]; p_ord: 'id' | 'offer_id'.
-- Returns each product_cards_list row as json (r) plus its group key (k).
create or replace function public.cards_mix_rows(
  p_col text, p_ord text, p_asc boolean, p_specs jsonb, p_max numeric,
  p_stores text[] default null, p_leafs text[] default null, p_rate numeric default null,
  p_drop boolean default false, p_coupon boolean default false, p_disc numeric default null,
  p_tokens text[] default null, p_tokcats text[] default null
) returns table(k text, r jsonb) language plpgsql stable as $$
declare
  s record;
  col text := case when p_col = 'category_slug' then 'category_slug' else 'root_category_slug' end;
  ord text := case when p_ord = 'offer_id' then 'offer_id' else 'id' end;
  dir text := case when p_asc then 'asc' else 'desc' end;
begin
  for s in select * from jsonb_to_recordset(p_specs) as x(gk text, a int, b int) loop
    if s.b < s.a then continue; end if;
    return query execute format($q$
      with ids as (
        select m.id, m.%1$I as o from public.product_cards_mv m
        %2$s
        where m.%3$I is not distinct from $1
          and public._card_match(m, %4$s, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        order by m.%1$I %5$s nulls last, m.id
        offset $11 limit $12
      )
      select $1::text, to_jsonb(v) from ids join public.product_cards_list v on v.id = ids.id
      order by ids.o %5$s nulls last, ids.id
    $q$, ord,
      case when p_tokens is null then '' else 'join public.products p on p.id = m.id and p.status = ''approved''' end,
      col,
      case when p_tokens is null then 'null, null, null' else 'p.title, p.brand, p.category_id' end,
      dir)
    using s.gk, p_max, p_stores, p_leafs, p_rate, p_drop, p_coupon, p_disc, p_tokens, p_tokcats, s.a, s.b - s.a + 1;
  end loop;
end $$;

grant execute on function public._card_match(public.product_cards_mv, text, text, bigint, numeric, text[], text[], numeric, boolean, boolean, numeric, text[], text[]) to anon, authenticated, service_role;
grant execute on function public.cards_group_counts(text, numeric, text[], text[], numeric, boolean, boolean, numeric, text[], text[]) to anon, authenticated, service_role;
grant execute on function public.cards_mix_rows(text, text, boolean, jsonb, numeric, text[], text[], numeric, boolean, boolean, numeric, text[], text[]) to anon, authenticated, service_role;
