-- 0008: freshness filter (stale offers hidden from listings / drops / lowest price) and
-- time-windowed price drops (last N hours, minimum %). Values live in settings, editable in admin.

insert into public.settings (key, value) values
  ('freshness',   '{"stale_hours": 72, "verify_after_hours": 48, "verify_batch": 60}'::jsonb),
  ('price_drops', '{"window_hours": 48, "min_pct": 5}'::jsonb)
on conflict (key) do nothing;

-- Reads one numeric field of a settings row (security definer: settings has no public read policy).
create or replace function public.setting_num(p_key text, p_field text, p_default numeric)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select (value ->> p_field)::numeric from settings where key = p_key), p_default)
$$;
grant execute on function public.setting_num(text, text, numeric) to anon, authenticated, service_role;

create index if not exists offers_last_checked_idx on public.offers (last_checked_at);

-- Same columns as before (create or replace keeps product_cards_mv / batch_counts valid).
create or replace view public.product_cards with (security_invoker = on) as
 WITH cfg AS (
         SELECT now() - make_interval(hours => public.setting_num('freshness', 'stale_hours', 72)::int) AS fresh_after,
                now() - make_interval(hours => public.setting_num('price_drops', 'window_hours', 48)::int) AS drop_after,
                public.setting_num('price_drops', 'min_pct', 5) AS drop_min_pct
        ), live AS (
         SELECT o.id AS offer_id, o.product_id, o.price, o.mrp, o.store_id, o.last_checked_at,
            COALESCE(p_1.match_group_id, p_1.id) AS gkey
           FROM offers o
             JOIN products p_1 ON p_1.id = o.product_id
             CROSS JOIN cfg
          WHERE o.in_stock AND o.price <= 999::numeric AND p_1.status = 'approved'::text
            AND o.last_checked_at >= cfg.fresh_after
        ), best AS (
         SELECT DISTINCT ON (l.gkey) l.gkey, l.offer_id, l.price, l.mrp, l.store_id
           FROM live l
          ORDER BY l.gkey, l.price, l.last_checked_at DESC
        ), grp AS (
         SELECT l.gkey, count(DISTINCT l.store_id) AS store_count, count(DISTINCT l.product_id) AS group_size,
            array_agg(DISTINCT s_1.slug ORDER BY s_1.slug) AS store_slugs
           FROM live l JOIN stores s_1 ON s_1.id = l.store_id
          GROUP BY l.gkey
        ), prim AS (
         SELECT DISTINCT ON (p_1.match_group_id) p_1.match_group_id, p_1.id
           FROM products p_1
          WHERE p_1.match_group_id IS NOT NULL AND p_1.status = 'approved'::text
          ORDER BY p_1.match_group_id, p_1.rating_count DESC, p_1.created_at, p_1.id
        ), prev AS (
         -- A drop counts only when the latest price change happened inside the window and is at least min_pct.
         SELECT b_1.offer_id, cur.recorded_at AS cur_at,
            ( SELECT ph.price FROM price_history ph
               WHERE ph.offer_id = b_1.offer_id AND (ph.recorded_at, ph.id) < (cur.recorded_at, cur.id)
               ORDER BY ph.recorded_at DESC, ph.id DESC LIMIT 1) AS prev_price
           FROM best b_1
           LEFT JOIN LATERAL ( SELECT ph.id, ph.recorded_at FROM price_history ph
                 WHERE ph.offer_id = b_1.offer_id ORDER BY ph.recorded_at DESC, ph.id DESC LIMIT 1) cur ON true
        )
 SELECT p.id, p.slug, p.title, p.brand, p.image_url, p.status, p.popularity, p.rating, p.rating_count, p.created_at,
    c.slug AS category_slug, c.name AS category_name,
    COALESCE(rc.slug, c.slug) AS root_category_slug, COALESCE(rc.name, c.name) AS root_category_name,
    b.offer_id, b.price, COALESCE(b.mrp, b.price) AS mrp, s.slug AS store_slug,
    COALESCE(g.store_count, 1::bigint) AS store_count,
    CASE WHEN pr.cur_at >= cfg.drop_after AND pr.prev_price > b.price
              AND (pr.prev_price - b.price) * 100 >= cfg.drop_min_pct * pr.prev_price
         THEN pr.prev_price - b.price ELSE 0::numeric END AS drop,
    (EXISTS ( SELECT 1 FROM coupons cp
          WHERE cp.store_id = b.store_id AND cp.active AND cp.min_order <= b.price AND (cp.source = 'admin'::text OR cp.code IS NOT NULL) AND (cp.valid_until IS NULL OR cp.valid_until > now()))) AS has_coupon,
    p.match_group_id, COALESCE(g.group_size, 1::bigint) AS group_size,
    p.match_group_id IS NULL OR pm.id = p.id AS is_primary,
    COALESCE(g.store_slugs, ARRAY[s.slug]) AS store_slugs
   FROM products p
     JOIN best b ON b.gkey = COALESCE(p.match_group_id, p.id)
     JOIN stores s ON s.id = b.store_id
     CROSS JOIN cfg
     LEFT JOIN grp g ON g.gkey = b.gkey
     LEFT JOIN prim pm ON pm.match_group_id = p.match_group_id
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN categories rc ON rc.id = c.parent_id
     LEFT JOIN prev pr ON pr.offer_id = b.offer_id
  WHERE p.status = 'approved'::text;
