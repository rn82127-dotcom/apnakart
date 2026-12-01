-- 0006: cross-store product matching ("match groups").
--
-- Every store listing stays its own row in products (own slug, title, images, offers). Listings that are the same
-- item at DIFFERENT stores share products.match_group_id. The product page loads the offers of every approved
-- product in the group, and product_cards / product_cards_mv show one card per group (is_primary) with the group's
-- lowest price and store count.
--
-- How two listings are judged the same item (all must hold):
--   * same root category, same brand key (brand's first word, or the title's first word when the brand is unknown;
--     generic words like "generic", "women", "premium" mean "unknown" and the product is never matched)
--   * same size signature: pack count (pack of 2 / set of 3 / 2 pcs), GB/TB, ml/L, g/kg, mAh, W, cm/m,
--     "without <x>"
--   * same model tokens in the title head (anything with a digit: "Airdopes 141", "Galaxy A14", "13C") plus
--     pro/max/plus/ultra/lite/mini/gen/5G next to them
--   * colour words equal when both titles name a colour; gender equal when both titles name one
--   * trigram similarity of the head >= 0.6 (titles with a model number), or head >= 0.7 and whole title >= 0.75
--     with prices within 1.8x and a head of 3+ words (titles without a model number)
--   * neither head has a word the other title lacks on both sides ("Rio Spatter" vs "Rio Marble")
--   * prices within 2.5x, the two listings have no store in common
--   * the match is unambiguous: when a listing has a near-identical twin at its own store (same title, usually a
--     colour/size variant the title does not name), or two listings of one other store both match, nothing is grouped.
--
-- Scale: features are computed once per product (trigger on insert / title / brand / category change) and stored in
-- match_* columns; matching only compares products inside one (root category, brand key, size signature) block
-- through a btree index (largest block on the live catalogue: ~250 rows). Admin overrides: match_unlink() takes a
-- product out of its group and sets match_locked so the matcher never regroups it; match_unlock() undoes that.
--
-- Apply, then run the backfill (see HANDOFF.md, "Cross-store matching"):
--   cd scraper && npx tsx src/match.ts            # features, then matching, then refresh_product_cards()

create extension if not exists pg_trgm;

-- The live has_coupon rule reads coupons.source (added directly on the live DB). Keep fresh installs compatible.
alter table public.coupons add column if not exists source text not null default 'admin';

alter table public.products add column if not exists match_locked boolean not null default false;
comment on column public.products.match_group_id is 'Same item at different stores (0006). Null = not matched.';
comment on column public.products.match_locked   is 'Admin override: the matcher never adds this product to a group (set by match_unlink).';

-- Normalised title features, one row per product. A side table, so computing them never rewrites the wide products
-- rows (and their three trigram indexes); about 6 MB for 64k products.
create table if not exists public.product_match (
  product_id uuid primary key references public.products(id) on delete cascade,
  root       smallint,   -- root category id
  brand      text,       -- brand key; null = unknown/generic, never matched
  core       text,       -- title head without brand / filler / colours
  norm       text,       -- whole title without brand / filler / colours
  models     text[],     -- model tokens of the head
  variant    text,       -- size signature ('' = none)
  colours    text[],
  gender     text,
  updated_at timestamptz not null default now()
);
alter table public.product_match enable row level security;   -- service role only (no policies)
create index if not exists product_match_block_idx on public.product_match (root, brand, variant) where brand is not null;

-- ---------------------------------------------------------------------------
-- Normalisation (pure functions; unit-tested in scraper/test/match.test.ts with PGlite)
-- ---------------------------------------------------------------------------

-- Title normalisation for cross-store matching. Pure function of (title, brand): no table access.
create or replace function public.match_features(
  p_title text, p_brand text,
  out brand_key text,   -- first word of the brand (or of the title when the brand is unknown); null when generic
  out core text,        -- "head" of the title (before the first comma / bracket / "with"), brand + noise + colours removed
  out norm text,        -- whole title, brand + noise + colours removed
  out models text[],    -- model tokens from the head (anything with a digit, plus pro/max/plus/gen... when a digit is present)
  out variant text,     -- size signature: pack count, GB, ml, g, mAh, W, cm (sorted, space separated; '' = none)
  out colours text[],   -- colour words (sorted, distinct)
  out gender text)      -- 'f', 'm', 'fm' or ''
language plpgsql immutable parallel safe as $$
declare
  t text;
  r text[];
  n numeric;
  pack int := 1;
  vs text[] := '{}';
  toks text[];
  htoks text[];
  btoks text[] := '{}';
  head text;
  tok text;
  has_digit boolean := false;
  colour_re constant text := '^((light|dark|sky|navy|royal|baby|rose|off|wine|lemon|bottle|sea|neon|olive)?(black|white|red|blue|green|yellow|pink|purple|violet|orange|brown|grey|silver|gold|beige|maroon|navy|teal|cyan|mint|olive|peach|cream|ivory|copper|bronze|wine|lavender|magenta|turquoise|khaki|mustard|coral|charcoal|aqua|rust)|multicolour|transparent)$';
  stop constant text[] := array[
    'and','with','for','of','the','a','an','in','on','to','by','from','at','is','it','this','that','or','as','all','your','you',
    'new','latest','original','genuine','premium','quality','high','best','super','stylish','fancy','trendy','designer','fashion',
    'fashionable','beautiful','cute','elegant','attractive','classic','modern','traditional','ethnic','casual','party','wear','daily',
    'use','set','pack','combo','pcs','pc','piece','pieces','women','womens','woman','men','mens','girls','girl','boys','boy','ladies',
    'unisex','kids','tws','true','truly','wireless','bluetooth','earbuds','earbud','earphone','earphones','headset','headphone',
    'headphones','ear','mic','jet','bold','color','colour','colours','colors','size','free','item','product','type'];
  quals constant text[] := array['pro','max','plus','ultra','lite','mini','neo','prime','fe','se','gen','n2g','n3g','n4g','n5g'];
  generic_brand constant text[] := array['the','new','latest','generic','unbranded','premium','stylish','high','best','super','women',
    'womens','men','mens','kids','girls','boys','combo','pack','set','trendy','fancy','designer','fashion','smart','wireless','bluetooth',
    'stainless','cotton','silicone','plastic','handmade','ms','original','genuine','top','branded','beautiful','cute','multi',
    'universal','unknown','na','no','other','others','imported','local','brand','nobrand','noname'];
begin
  t := ' ' || lower(coalesce(p_title, '')) || ' ';
  t := translate(t, '’`´', '''''''');
  t := regexp_replace(t, '''s\M', 's', 'g');                       -- women's -> womens
  t := replace(t, '&', ' and ');
  t := replace(t, '+', ' plus ');
  t := regexp_replace(t, '(\d),(\d{3})', '\1\2', 'g');             -- 1,000 -> 1000
  t := regexp_replace(t, 'multi[\s-]*colou?r(ed|s)?|multicolou?r(ed|s)?', ' multicolour ', 'g');
  t := regexp_replace(t, '\mgr[ae]y\M', 'grey', 'g');
  t := regexp_replace(t, '\mgolden\M', 'gold', 'g');
  t := regexp_replace(t, '\m(light|dark|sky|navy|royal|baby|rose|off|wine|lemon|bottle|sea|neon|olive)[\s-]+(black|white|red|blue|green|yellow|pink|purple|grey|gold|silver|brown|orange)\M', ' \1\2 ', 'g');
  t := regexp_replace(t, '\m([2-5])g\M', ' n\1g ', 'g');            -- 5G network, not 5 grams ("5 g" with a space stays weight)

  -- pack / set / pair counts
  for r in select regexp_matches(t, '\m(?:pack|set|combo|box|bundle|pair)\s*of\s*(\d{1,3})\M', 'g') loop pack := greatest(pack, r[1]::int); end loop;
  for r in select regexp_matches(t, '\m(\d{1,3})\s*(?:pcs|pc|pieces|piece|units|unit|nos|pack|pk|u|pairs|pair)\M', 'g') loop pack := greatest(pack, r[1]::int); end loop;
  for r in select regexp_matches(t, '\m(?:pack|pk)\s*(\d{1,3})\M', 'g') loop pack := greatest(pack, r[1]::int); end loop;
  t := regexp_replace(t, '\m(?:pack|set|combo|box|bundle|pair)\s*of\s*\d{1,3}\M', ' ', 'g');
  t := regexp_replace(t, '\m\d{1,3}\s*(?:pcs|pc|pieces|piece|units|unit|nos|pack|pk|u|pairs|pair)\M', ' ', 'g');
  t := regexp_replace(t, '\m(?:pack|pk)\s*\d{1,3}\M', ' ', 'g');
  -- "combo" without a count means at least two items
  if pack = 1 and t ~ '\mcombo\M' and t !~ '\m(?:pack|set|combo)\s*of\s*1\M' then pack := 2; end if;

  -- "without mic" / "without case" is a different listing than the one with it
  for r in select regexp_matches(t, '\mwithout\s+([a-z]+)', 'g') loop vs := vs || ('no' || r[1]); end loop;

  -- storage
  for r in select regexp_matches(t, '\m(\d{1,4})\s*(gb|tb)\M', 'g') loop
    vs := vs || ('gb' || (r[1]::int * case when r[2] = 'tb' then 1024 else 1 end));
  end loop;
  t := regexp_replace(t, '\m\d{1,4}\s*(gb|tb)\M', ' ', 'g');
  -- volume -> ml
  for r in select regexp_matches(t, '\m(\d+(?:\.\d+)?)\s*(ml|l|ltr|ltrs|litre|litres|liter|liters)\M', 'g') loop
    n := r[1]::numeric * case when r[2] = 'ml' then 1 else 1000 end;
    vs := vs || ('ml' || round(n));
  end loop;
  t := regexp_replace(t, '\m\d+(?:\.\d+)?\s*(ml|l|ltr|ltrs|litre|litres|liter|liters)\M', ' ', 'g');
  -- weight -> g
  for r in select regexp_matches(t, '\m(\d+(?:\.\d+)?)\s*(kg|kgs|g|gm|gms|gram|grams)\M', 'g') loop
    n := r[1]::numeric * case when r[2] in ('kg', 'kgs') then 1000 else 1 end;
    vs := vs || ('g' || round(n, 1)::text);
  end loop;
  t := regexp_replace(t, '\m\d+(?:\.\d+)?\s*(kg|kgs|g|gm|gms|gram|grams)\M', ' ', 'g');
  -- battery, power, length
  for r in select regexp_matches(t, '\m(\d{3,6})\s*mah\M', 'g') loop vs := vs || ('mah' || r[1]); end loop;
  t := regexp_replace(t, '\m\d{3,6}\s*mah\M', ' ', 'g');
  for r in select regexp_matches(t, '\m(\d+(?:\.\d+)?)\s*(?:w|watt|watts)\M', 'g') loop vs := vs || ('w' || round(r[1]::numeric)); end loop;
  t := regexp_replace(t, '\m\d+(?:\.\d+)?\s*(?:w|watt|watts)\M', ' ', 'g');
  for r in select regexp_matches(t, '\m(\d+(?:\.\d+)?)\s*(cm|m|mtr|mtrs|meter|meters|metre|metres)\M', 'g') loop
    n := r[1]::numeric * case when r[2] = 'cm' then 1 else 100 end;
    vs := vs || ('cm' || round(n));
  end loop;
  t := regexp_replace(t, '\m\d+(?:\.\d+)?\s*(cm|m|mtr|mtrs|meter|meters|metre|metres)\M', ' ', 'g');

  -- numbers that describe features, not the model (playback hours, BT version, drivers, IP rating, ...)
  t := regexp_replace(t, '\m(?:bluetooth|bt)\s*v?\s*\d+(?:\.\d+)?\M', ' bluetooth ', 'g');
  t := regexp_replace(t, '\mv\s?\d+\.\d+\M', ' ', 'g');
  t := regexp_replace(t, '\m\d+(?:\.\d+)?\s*(?:h|hr|hrs|hour|hours|v|mm|ms|db|hz|khz|mhz|fps|rpm|a|amp|amps|mics?|microphones?|years?|yrs?|months?|days?|mins?|minutes|sec|seconds|inch|inches|ft|feet|x)\M', ' ', 'g');
  t := regexp_replace(t, '\mipx?\s?\d+\M', ' ', 'g');
  t := regexp_replace(t, '\d+(?:\.\d+)?\s*%', ' ', 'g');
  t := regexp_replace(t, '\m\d+\.\d+\M', ' ', 'g');

  -- gender
  gender := case when t ~ '\m(women|womens|woman|womans|girls|girl|ladies|lady|female)\M' or t ~ '\munisex\M' then 'f' else '' end
         || case when t ~ '\m(men|mens|boys|boy|male|gents)\M' or t ~ '\munisex\M' then 'm' else '' end;

  -- head: up to the first comma, bracket, pipe, dash or "with"
  head := (regexp_split_to_array(t, '[,|(\[]|\s[-–]\s|\mwith\M'))[1];

  -- brand
  btoks := coalesce(string_to_array(trim(regexp_replace(lower(coalesce(p_brand, '')), '[^a-z0-9]+', ' ', 'g')), ' '), '{}');
  btoks := array_remove(btoks, '');
  toks := array_remove(string_to_array(trim(regexp_replace(t, '[^a-z0-9]+', ' ', 'g')), ' '), '');
  if cardinality(btoks) = 0 and cardinality(toks) > 0 then btoks := toks[1:1]; end if;
  brand_key := case when cardinality(btoks) = 0 then null
                    when length(btoks[1]) <= 2 and cardinality(btoks) > 1 then btoks[1] || btoks[2]
                    else btoks[1] end;
  if brand_key = any (generic_brand) or brand_key ~ '^\d+$' then brand_key := null; end if;

  htoks := array_remove(string_to_array(trim(regexp_replace(head, '[^a-z0-9]+', ' ', 'g')), ' '), '');
  colours := coalesce((select array_agg(distinct x order by x) from unnest(toks) x where x ~ colour_re), '{}');
  models := coalesce((select array_agg(distinct x order by x) from unnest(htoks) x where x ~ '\d' and not x = any (btoks)), '{}');
  if cardinality(models) > 0 then
    models := coalesce((select array_agg(distinct x order by x) from unnest(models || array(select x from unnest(htoks) x where x = any (quals))) x), '{}');
  end if;
  core := coalesce((select string_agg(x, ' ' order by i) from unnest(htoks) with ordinality u(x, i)
                    where not x = any (stop) and not x = any (btoks)), '');
  norm := coalesce((select string_agg(x, ' ' order by i) from unnest(toks[1:30]) with ordinality u(x, i)
                    where not x = any (stop) and not x = any (btoks)), '');
  if core = '' then core := norm; end if;
  -- The same size listed twice ("100 ml + 100 ml") is a pack of two.
  pack := greatest(pack, coalesce((select max(cnt) from (select count(*) cnt from unnest(vs) x where x ~ '^(ml|g)' group by x) y), 1)::int);
  if pack > 1 then vs := vs || ('x' || pack); end if;
  variant := coalesce((select string_agg(distinct x, ' ' order by x) from unnest(vs) x), '');
end $$;

-- Pair score for two products already in the same block (same root category, brand key and size signature).
-- Null = not the same item. Otherwise 0..1 (mean of head and whole-title trigram similarity).
create or replace function public.match_score(
  a_core text, a_norm text, a_models text[], a_colours text[], a_gender text, a_price numeric,
  b_core text, b_norm text, b_models text[], b_colours text[], b_gender text, b_price numeric)
returns real language plpgsql immutable parallel safe as $$
declare
  ratio numeric;
  sc real;
  sn real;
begin
  if a_price is null or b_price is null or least(a_price, b_price) <= 0 then return null; end if;
  ratio := greatest(a_price, b_price) / least(a_price, b_price);
  if ratio > 2.5 then return null; end if;
  if a_gender <> '' and b_gender <> '' and a_gender <> b_gender then return null; end if;
  if cardinality(a_colours) > 0 and cardinality(b_colours) > 0 and a_colours <> b_colours then return null; end if;
  if a_models is distinct from b_models then return null; end if;   -- '{}' = '{}' when neither has a model number
  -- Each side's head has a word the other title lacks ("Rio Spatter" vs "Rio Marble"): different design or model.
  if exists (select 1 from unnest(string_to_array(a_core, ' ')) x where length(x) > 2 and x <> all (string_to_array(b_norm, ' ')))
     and exists (select 1 from unnest(string_to_array(b_core, ' ')) x where length(x) > 2 and x <> all (string_to_array(a_norm, ' '))) then
    return null;
  end if;
  -- The product name (first three words of the head) must appear in the other title: "Onion Black Seed Hair Oil"
  -- is not "Black Seed Hair Oil". Costs a few true matches ("Trueware GRUB 2" vs "Trueware 2") on purpose.
  if exists (select 1 from unnest((string_to_array(a_core, ' '))[1:3]) x where length(x) > 2 and x !~ '[0-9]' and x <> all (string_to_array(b_norm, ' ')))
     or exists (select 1 from unnest((string_to_array(b_core, ' '))[1:3]) x where length(x) > 2 and x !~ '[0-9]' and x <> all (string_to_array(a_norm, ' '))) then
    return null;
  end if;
  sc := similarity(a_core, b_core);
  sn := similarity(a_norm, b_norm);
  if cardinality(a_models) > 0 then
    if sc < 0.6 then return null; end if;
  else
    -- No model number: titles must be near-identical and prices close.
    -- Too generic to tell listings apart ("Alloy Bracelet") when the head has fewer than 3 words.
    if ratio > 1.8 or sc < 0.7 or sn < 0.75 or least(cardinality(string_to_array(a_core, ' ')), cardinality(string_to_array(b_core, ' '))) < 3 then
      return null;
    end if;
  end if;
  return (sc + sn) / 2;
end $$;

-- ---------------------------------------------------------------------------
-- Stored features
-- ---------------------------------------------------------------------------

create or replace function public.match_root_of(p_category smallint) returns smallint
language sql stable as $$
  select coalesce(c.parent_id, c.id) from public.categories c where c.id = p_category
$$;

-- Features for one product row (used by the trigger and the batch backfill).
create or replace function public.match_upsert_features(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into product_match (product_id, root, brand, core, norm, models, variant, colours, gender, updated_at)
  select p.id, match_root_of(p.category_id), f.brand_key, f.core, f.norm, f.models, f.variant, f.colours, f.gender, now()
  from products p cross join lateral match_features(p.title, p.brand) f
  where p.id = any (p_ids)
  on conflict (product_id) do update
    set root = excluded.root, brand = excluded.brand, core = excluded.core, norm = excluded.norm, models = excluded.models,
        variant = excluded.variant, colours = excluded.colours, gender = excluded.gender, updated_at = excluded.updated_at;
  get diagnostics n = row_count;
  return n;
end $$;

-- Keeps product_match in step with title / brand / category (insert and edits of those columns).
create or replace function public.products_match_features() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform match_upsert_features(array[new.id]);
  return null;
end $$;

drop trigger if exists products_match_features on public.products;
create trigger products_match_features
after insert or update of title, brand, category_id on public.products
for each row execute function public.products_match_features();

-- updated_at should mean "the listing changed", not "the matcher grouped it".
create or replace function public.products_touch_updated_at() returns trigger
language plpgsql as $$
begin
  if (to_jsonb(new) - array['updated_at', 'match_group_id', 'match_locked'])
     is distinct from (to_jsonb(old) - array['updated_at', 'match_group_id', 'match_locked']) then
    new.updated_at := now();
  end if;
  return new;
end $$;

drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
for each row execute function public.products_touch_updated_at();

-- Backfill: features for up to p_limit products that have none yet. Call until it returns 0.
-- After changing match_features(): `truncate product_match;` and run it again.
create or replace function public.match_refresh_features(p_limit int default 2000) returns int
language plpgsql security definer set search_path = public as $$
begin
  return match_upsert_features(array(
    select p.id from products p
    where not exists (select 1 from product_match m where m.product_id = p.id)
    order by p.id limit greatest(p_limit, 1)));
end $$;

-- ---------------------------------------------------------------------------
-- Pair check + group assignment
-- ---------------------------------------------------------------------------

-- Lowest offer price (any stock) and the stores a product is sold at.
create or replace function public.match_offer_info(p_id uuid, out stores smallint[], out price numeric)
language sql stable as $$
  select array_agg(distinct o.store_id order by o.store_id), min(o.price) from public.offers o where o.product_id = p_id
$$;

-- Full pair check between two products by id (same block + match_score). Null = not the same item.
create or replace function public.match_pair(a_id uuid, b_id uuid) returns real
language plpgsql stable security definer set search_path = public as $$
declare a record; b record; ai record; bi record;
begin
  select * into a from product_match where product_id = a_id;
  select * into b from product_match where product_id = b_id;
  if a.product_id is null or b.product_id is null or a.brand is null or a.root is distinct from b.root
     or a.brand is distinct from b.brand or a.variant is distinct from b.variant then
    return null;
  end if;
  select * into ai from match_offer_info(a_id);
  select * into bi from match_offer_info(b_id);
  if ai.stores is null or bi.stores is null or ai.stores && bi.stores then return null; end if;
  return match_score(a.core, a.norm, a.models, a.colours, a.gender, ai.price,
                     b.core, b.norm, b.models, b.colours, b.gender, bi.price);
end $$;

-- Matches one product against its block and assigns match_group_id. Returns the product's group (or null).
-- Never moves a product that is already grouped, never touches locked or rejected products, never puts two
-- listings of one store in a group.
create or replace function public.match_product(p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  x record;
  xf record;
  xi record;
  g uuid;
  gstores smallint[];
  c record;
  ok boolean;
  m uuid;
begin
  select id, status, match_group_id, match_locked into x from products where id = p_id;
  if x.id is null then return null; end if;
  select * into xf from product_match where product_id = p_id;
  if x.match_locked or x.status = 'rejected' or xf.product_id is null or xf.brand is null or xf.root is null then
    return x.match_group_id;
  end if;
  -- One matcher per block at a time (parallel scraper runs).
  perform pg_advisory_xact_lock(hashtext('apnakart-match:' || xf.root || ':' || xf.brand));
  select * into xi from match_offer_info(p_id);
  if xi.stores is null then return x.match_group_id; end if;

  create temp table if not exists _match_cand (id uuid, gid uuid, locked boolean, stores smallint[], score real) on commit drop;
  truncate _match_cand;
  insert into _match_cand
  select cm.product_id, cp.match_group_id, cp.match_locked, ci.stores,
         match_score(xf.core, xf.norm, xf.models, xf.colours, xf.gender, xi.price,
                     cm.core, cm.norm, cm.models, cm.colours, cm.gender, ci.price)
  from product_match cm
  join products cp on cp.id = cm.product_id
  cross join lateral match_offer_info(cm.product_id) ci
  where cm.root = xf.root and cm.brand = xf.brand and cm.variant = xf.variant
    and cm.product_id <> p_id and cp.status <> 'rejected' and ci.stores is not null;
  delete from _match_cand where score is null;

  -- A near-identical listing at x's own store: the title does not tell the variants apart, so do not guess.
  if exists (select 1 from _match_cand where stores && xi.stores) then return x.match_group_id; end if;
  -- Two listings of the same other store both match x: ambiguous for that store, drop both.
  delete from _match_cand a where exists (select 1 from _match_cand b where b.id <> a.id and b.stores && a.stores);
  if not exists (select 1 from _match_cand) then return x.match_group_id; end if;

  g := x.match_group_id;
  if g is null then
    -- Join an existing group only when x matches every member and adds a new store.
    for c in select k.gid, max(k.score) as score from _match_cand k where k.gid is not null group by k.gid order by 2 desc loop
      select array_agg(distinct o.store_id) into gstores
        from products p join offers o on o.product_id = p.id where p.match_group_id = c.gid;
      ok := not coalesce(gstores && xi.stores, false)
            and not exists (select 1 from products p where p.match_group_id = c.gid
                            and not exists (select 1 from _match_cand k where k.id = p.id));
      if ok then g := c.gid; exit; end if;
    end loop;
  end if;

  if g is null then
    if not exists (select 1 from _match_cand where gid is null and not locked) then return null; end if;
    g := gen_random_uuid();
  end if;
  if x.match_group_id is distinct from g then
    update products set match_group_id = g where id = p_id;
  end if;

  select array_agg(distinct o.store_id) into gstores
    from products p join offers o on o.product_id = p.id where p.match_group_id = g;

  -- Pull in ungrouped listings from stores the group does not have yet, best score first, when they match every member.
  for c in select * from _match_cand where gid is null and not locked order by score desc, id loop
    continue when c.stores && gstores;
    ok := true;
    for m in select p.id from products p where p.match_group_id = g loop
      if match_pair(c.id, m) is null then ok := false; exit; end if;
    end loop;
    if ok then
      update products set match_group_id = g where id = c.id and match_group_id is null and not match_locked;
      gstores := gstores || c.stores;
    end if;
  end loop;

  -- A group of one is no group.
  if (select count(*) from products where match_group_id = g) < 2 then
    update products set match_group_id = null where match_group_id = g;
    return null;
  end if;
  return g;
end $$;

-- Matches several products (the scraper calls this with the ids it just inserted). Returns how many are grouped.
create or replace function public.match_products(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare i uuid; n int := 0;
begin
  foreach i in array coalesce(p_ids, '{}') loop
    if public.match_product(i) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Keyset batch over the catalogue for the backfill script: tries up to p_limit ungrouped products with id > p_after
-- (optionally one root category). Returns {"last_id", "processed", "grouped"}; call again with last_id until
-- processed = 0. 300-500 per call stays inside the API's 8 s statement timeout.
create or replace function public.match_backfill_batch(p_after uuid default null, p_limit int default 400, p_root smallint default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare i uuid; last uuid := null; n int := 0; grouped int := 0;
begin
  for i in
    select m.product_id from product_match m join products p on p.id = m.product_id
    where (p_after is null or m.product_id > p_after) and (p_root is null or m.root = p_root)
      and m.brand is not null and p.status <> 'rejected' and p.match_group_id is null and not p.match_locked
    order by m.product_id limit greatest(p_limit, 1)
  loop
    last := i; n := n + 1;
    if public.match_product(i) is not null then grouped := grouped + 1; end if;
  end loop;
  return jsonb_build_object('last_id', last, 'processed', n, 'grouped', grouped);
end $$;

-- Clears automatic groups before a full re-run (locked products are never grouped anyway).
-- p_root limits it to one root category.
create or replace function public.match_reset(p_root smallint default null) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update products p set match_group_id = null
   where p.match_group_id is not null
     and (p_root is null or exists (select 1 from product_match m where m.product_id = p.id and m.root = p_root));
  get diagnostics n = row_count;
  return n;
end $$;

-- Admin: take a product out of its group and keep it out. Returns how many products stay in the old group.
create or replace function public.match_unlink(p_id uuid) returns int
language plpgsql security definer set search_path = public as $$
declare g uuid; left_n int;
begin
  select match_group_id into g from products where id = p_id;
  update products set match_group_id = null, match_locked = true where id = p_id;
  if g is null then return 0; end if;
  select count(*) into left_n from products where match_group_id = g;
  if left_n < 2 then
    update products set match_group_id = null where match_group_id = g;
    left_n := 0;
  end if;
  return left_n;
end $$;

-- Admin: allow automatic matching again and try it right away. Returns the new group (or null).
create or replace function public.match_unlock(p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  update products set match_locked = false where id = p_id;
  return public.match_product(p_id);
end $$;

-- Admin: group sizes for a page of products.
create or replace function public.match_group_sizes(p_groups uuid[]) returns table (match_group_id uuid, size bigint)
language sql stable security definer set search_path = public as $$
  select p.match_group_id, count(*) from public.products p where p.match_group_id = any (p_groups) group by 1
$$;

revoke all on function public.match_refresh_features(int) from public, anon, authenticated;
revoke all on function public.match_upsert_features(uuid[]) from public, anon, authenticated;
revoke all on function public.match_pair(uuid, uuid) from public, anon, authenticated;
revoke all on function public.match_product(uuid) from public, anon, authenticated;
revoke all on function public.match_products(uuid[]) from public, anon, authenticated;
revoke all on function public.match_backfill_batch(uuid, int, smallint) from public, anon, authenticated;
revoke all on function public.match_reset(smallint) from public, anon, authenticated;
revoke all on function public.match_unlink(uuid) from public, anon, authenticated;
revoke all on function public.match_unlock(uuid) from public, anon, authenticated;
revoke all on function public.match_group_sizes(uuid[]) from public, anon, authenticated;
grant execute on function public.match_refresh_features(int) to service_role;
grant execute on function public.match_upsert_features(uuid[]) to service_role;
grant execute on function public.match_pair(uuid, uuid) to service_role;
grant execute on function public.match_product(uuid) to service_role;
grant execute on function public.match_products(uuid[]) to service_role;
grant execute on function public.match_backfill_batch(uuid, int, smallint) to service_role;
grant execute on function public.match_reset(smallint) to service_role;
grant execute on function public.match_unlink(uuid) to service_role;
grant execute on function public.match_unlock(uuid) to service_role;
grant execute on function public.match_group_sizes(uuid[]) to service_role;

-- ---------------------------------------------------------------------------
-- Cards: one per group, group-wide best price and store count
-- ---------------------------------------------------------------------------

drop view if exists public.product_cards cascade;   -- also drops product_cards_mv and batch_counts (recreated below)

create view public.product_cards with (security_invoker = on) as
with live as (
  select o.id as offer_id, o.product_id, o.price, o.mrp, o.store_id, o.last_checked_at,
         coalesce(p.match_group_id, p.id) as gkey
  from public.offers o
  join public.products p on p.id = o.product_id
  where o.in_stock and o.price <= 999 and p.status = 'approved'
),
best as (
  select distinct on (l.gkey) l.gkey, l.offer_id, l.price, l.mrp, l.store_id
  from live l
  order by l.gkey, l.price asc, l.last_checked_at desc
),
grp as (
  select l.gkey, count(distinct l.store_id) as store_count, count(distinct l.product_id) as group_size,
         array_agg(distinct s.slug order by s.slug) as store_slugs
  from live l join public.stores s on s.id = l.store_id
  group by l.gkey
),
prim as (
  -- The card a group shows in listings: most-rated member, then the oldest.
  select distinct on (p.match_group_id) p.match_group_id, p.id
  from public.products p
  where p.match_group_id is not null and p.status = 'approved'
  order by p.match_group_id, p.rating_count desc, p.created_at, p.id
),
prev as (
  select b.offer_id,
         (select ph.price from public.price_history ph
           where ph.offer_id = b.offer_id
           order by ph.recorded_at desc, ph.id desc offset 1 limit 1) as prev_price
  from best b
)
select p.id, p.slug, p.title, p.brand, p.image_url, p.status, p.popularity,
       p.rating, p.rating_count, p.created_at,
       c.slug as category_slug, c.name as category_name,
       coalesce(rc.slug, c.slug) as root_category_slug, coalesce(rc.name, c.name) as root_category_name,
       b.offer_id, b.price, coalesce(b.mrp, b.price) as mrp,
       s.slug as store_slug,
       coalesce(g.store_count, 1) as store_count,
       greatest(coalesce(pr.prev_price - b.price, 0), 0) as drop,
       exists (select 1 from public.coupons cp
               where cp.store_id = b.store_id and cp.active and cp.min_order <= b.price
                 and (cp.source = 'admin' or cp.code is not null)
                 and (cp.valid_until is null or cp.valid_until > now())) as has_coupon,
       p.match_group_id,
       coalesce(g.group_size, 1) as group_size,
       (p.match_group_id is null or pm.id = p.id) as is_primary,
       coalesce(g.store_slugs, array[s.slug]) as store_slugs
from public.products p
join best b on b.gkey = coalesce(p.match_group_id, p.id)
join public.stores s on s.id = b.store_id
left join grp g on g.gkey = b.gkey
left join prim pm on pm.match_group_id = p.match_group_id
left join public.categories c on c.id = p.category_id
left join public.categories rc on rc.id = c.parent_id
left join prev pr on pr.offer_id = b.offer_id
where p.status = 'approved';

-- Product counts per Price Store batch: one per group.
create view public.batch_counts with (security_invoker = on) as
select l.limit_price, count(pc.id) as product_count
from (values (199), (299), (499), (999)) as l(limit_price)
left join public.product_cards pc on pc.price <= l.limit_price and pc.is_primary
group by l.limit_price
order by l.limit_price;

grant select on public.product_cards, public.batch_counts to anon, authenticated;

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
create index product_cards_mv_group on public.product_cards_mv (match_group_id) where match_group_id is not null;
create index product_cards_mv_store_slugs on public.product_cards_mv using gin (store_slugs);

grant select on public.product_cards_mv to anon, authenticated;
