-- 0018: faster one-call listing RPCs (replaces the 0017 bodies).
-- 0017 ran a per-row filter function (not inlinable), ~2 s for counts and ~0.7 s per window,
-- so the anon 3 s timeout killed store filters like snapdeal/shopsy. Here the WHERE clause is
-- built once as plain SQL (indexes usable) and all windows come from one row_number() pass.

drop function if exists public.cards_mix_rows(text, text, boolean, jsonb, numeric, text[], text[], numeric, boolean, boolean, numeric, text[], text[]);
drop function if exists public.cards_group_counts(text, numeric, text[], text[], numeric, boolean, boolean, numeric, text[], text[]);
drop function if exists public._card_match(public.product_cards_mv, text, text, bigint, numeric, text[], text[], numeric, boolean, boolean, numeric, text[], text[]);

-- FROM + WHERE shared by both RPCs. Parameters are referenced as $1..$7 (see USING lists):
-- $1 max, $2 stores, $3 leafs, $4 rate, $5 disc, $6 tokens, $7 tokcats.
create or replace function public._cards_from_where(
  p_stores text[], p_leafs text[], p_rate numeric, p_drop boolean, p_coupon boolean,
  p_disc numeric, p_tokens text[], p_tokcats text[]
) returns text language plpgsql immutable as $$
declare
  w text := 'm.price <= $1 and coalesce(m.is_primary, true)';
  j text := '';
  i int;
begin
  if p_stores is not null then w := w || ' and m.store_slugs && $2'; end if;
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

-- Count per group (root_category_slug or category_slug).
create or replace function public.cards_group_counts(
  p_col text, p_max numeric, p_stores text[] default null, p_leafs text[] default null,
  p_rate numeric default null, p_drop boolean default false, p_coupon boolean default false,
  p_disc numeric default null, p_tokens text[] default null, p_tokcats text[] default null
) returns table(k text, c bigint) language plpgsql stable as $$
declare col text := case when p_col = 'category_slug' then 'category_slug' else 'root_category_slug' end;
begin
  return query execute format('select m.%I::text, count(*)', col)
    || public._cards_from_where(p_stores, p_leafs, p_rate, p_drop, p_coupon, p_disc, p_tokens, p_tokcats)
    || ' group by 1'
  using p_max, p_stores, p_leafs, p_rate, p_disc, p_tokens, p_tokcats;
end $$;

-- Rows for several (group, from, to) windows in one pass.
-- p_specs: [{"gk": "fashion" | null, "a": 0, "b": 3}, ...]; p_ord: 'id' | 'offer_id'.
-- Returns each product_cards_list row as json (r) plus its group key (k), in spec order then position.
create or replace function public.cards_mix_rows(
  p_col text, p_ord text, p_asc boolean, p_specs jsonb, p_max numeric,
  p_stores text[] default null, p_leafs text[] default null, p_rate numeric default null,
  p_drop boolean default false, p_coupon boolean default false, p_disc numeric default null,
  p_tokens text[] default null, p_tokcats text[] default null
) returns table(k text, r jsonb) language plpgsql stable as $$
declare
  col text := case when p_col = 'category_slug' then 'category_slug' else 'root_category_slug' end;
  ord text := case when p_ord = 'offer_id' then 'offer_id' else 'id' end;
  dir text := case when p_asc then 'asc nulls last' else 'desc nulls first' end;
begin
  return query execute
    format('with f as (select m.id, m.%1$I::text as g, row_number() over (partition by m.%1$I order by m.%2$I %3$s, m.id) - 1 as rn', col, ord, dir)
    || public._cards_from_where(p_stores, p_leafs, p_rate, p_drop, p_coupon, p_disc, p_tokens, p_tokcats)
    || '), s as (select x.gk, x.a, x.b, x.n from rows from (jsonb_to_recordset($8) as (gk text, a int, b int)) with ordinality as x(gk, a, b, n))
       select f.g, to_jsonb(v) from f
       join s on f.g is not distinct from s.gk and f.rn between s.a and s.b
       join public.product_cards_list v on v.id = f.id
       order by s.n, f.rn'
  using p_max, p_stores, p_leafs, p_rate, p_disc, p_tokens, p_tokcats, p_specs;
end $$;

grant execute on function public._cards_from_where(text[], text[], numeric, boolean, boolean, numeric, text[], text[]) to anon, authenticated, service_role;
grant execute on function public.cards_group_counts(text, numeric, text[], text[], numeric, boolean, boolean, numeric, text[], text[]) to anon, authenticated, service_role;
grant execute on function public.cards_mix_rows(text, text, boolean, jsonb, numeric, text[], text[], numeric, boolean, boolean, numeric, text[], text[]) to anon, authenticated, service_role;
