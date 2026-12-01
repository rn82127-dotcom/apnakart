-- 0002: sub-categories, search queries per category, root category in product_cards.
alter table public.categories add column if not exists parent_id smallint references public.categories(id) on delete cascade;
alter table public.categories add column if not exists search_query text;
create index if not exists categories_parent_idx on public.categories (parent_id);

insert into public.categories (slug, name, search_query, sort, parent_id) values
  ('true-wireless-earbuds', 'True Wireless Earbuds', 'true wireless earbuds', 1, (select id from public.categories where slug='earbuds')),
  ('neckband-earphones', 'Neckband Earphones', 'bluetooth neckband', 2, (select id from public.categories where slug='earbuds')),
  ('wired-earphones', 'Wired Earphones', 'wired earphones', 3, (select id from public.categories where slug='earbuds')),
  ('bluetooth-speakers', 'Bluetooth Speakers', 'bluetooth speaker', 4, (select id from public.categories where slug='earbuds')),
  ('chargers-cables', 'Chargers & Cables', 'mobile charger cable', 5, (select id from public.categories where slug='earbuds')),
  ('earrings', 'Earrings', 'earrings', 1, (select id from public.categories where slug='jewellery')),
  ('necklaces', 'Necklaces & Chains', 'necklace', 2, (select id from public.categories where slug='jewellery')),
  ('bangles-bracelets', 'Bangles & Bracelets', 'bangles bracelet', 3, (select id from public.categories where slug='jewellery')),
  ('rings', 'Rings', 'finger ring', 4, (select id from public.categories where slug='jewellery')),
  ('anklets', 'Anklets', 'anklet payal', 5, (select id from public.categories where slug='jewellery')),
  ('jewellery-sets', 'Jewellery Sets', 'jewellery set', 6, (select id from public.categories where slug='jewellery')),
  ('men-tshirts', 'Men T-Shirts', 'men t shirt', 1, (select id from public.categories where slug='fashion')),
  ('men-shirts', 'Men Shirts', 'men casual shirt', 2, (select id from public.categories where slug='fashion')),
  ('women-kurtis', 'Women Kurtis', 'women kurti', 3, (select id from public.categories where slug='fashion')),
  ('women-tops', 'Women Tops', 'women top', 4, (select id from public.categories where slug='fashion')),
  ('sarees', 'Sarees', 'saree', 5, (select id from public.categories where slug='fashion')),
  ('leggings', 'Leggings', 'women leggings', 6, (select id from public.categories where slug='fashion')),
  ('kids-wear', 'Kids Wear', 'kids clothing set', 7, (select id from public.categories where slug='fashion')),
  ('kitchen-tools', 'Kitchen Tools', 'kitchen tools', 1, (select id from public.categories where slug='kitchen')),
  ('storage-containers', 'Storage Containers', 'kitchen storage container', 2, (select id from public.categories where slug='kitchen')),
  ('water-bottles', 'Water Bottles', 'water bottle', 3, (select id from public.categories where slug='kitchen')),
  ('lunch-boxes', 'Lunch Boxes', 'lunch box', 4, (select id from public.categories where slug='kitchen')),
  ('cookware', 'Cookware', 'non stick tawa pan', 5, (select id from public.categories where slug='kitchen')),
  ('back-covers', 'Back Covers', 'mobile back cover', 1, (select id from public.categories where slug='mobile-covers')),
  ('screen-guards', 'Screen Guards', 'tempered glass screen guard', 2, (select id from public.categories where slug='mobile-covers')),
  ('mobile-holders', 'Mobile Holders & Stands', 'mobile holder stand', 3, (select id from public.categories where slug='mobile-covers')),
  ('lipstick', 'Lipstick', 'lipstick', 1, (select id from public.categories where slug='beauty')),
  ('face-wash', 'Face Wash', 'face wash', 2, (select id from public.categories where slug='beauty')),
  ('skincare', 'Skincare & Serums', 'face serum', 3, (select id from public.categories where slug='beauty')),
  ('hair-care', 'Hair Care', 'hair oil', 4, (select id from public.categories where slug='beauty')),
  ('makeup-kits', 'Makeup Kits', 'makeup kit', 5, (select id from public.categories where slug='beauty')),
  ('perfumes', 'Perfumes & Deodorants', 'perfume', 6, (select id from public.categories where slug='beauty')),
  ('soft-toys', 'Soft Toys', 'soft toy teddy', 1, (select id from public.categories where slug='toys')),
  ('educational-toys', 'Educational Toys', 'educational toys kids', 2, (select id from public.categories where slug='toys')),
  ('rc-toys', 'Remote Control Toys', 'remote control car', 3, (select id from public.categories where slug='toys')),
  ('puzzles-games', 'Puzzles & Board Games', 'puzzle board game', 4, (select id from public.categories where slug='toys')),
  ('wall-decor', 'Wall Stickers & Decor', 'wall sticker', 1, (select id from public.categories where slug='home-decor')),
  ('artificial-plants', 'Artificial Plants', 'artificial plant', 2, (select id from public.categories where slug='home-decor')),
  ('cushion-covers', 'Cushion Covers', 'cushion cover', 3, (select id from public.categories where slug='home-decor')),
  ('bedsheets', 'Bedsheets', 'double bedsheet', 4, (select id from public.categories where slug='home-decor')),
  ('decor-lights', 'Decorative Lights', 'led string lights', 5, (select id from public.categories where slug='home-decor')),
  ('men-sneakers', 'Men Sneakers', 'men sneakers', 1, (select id from public.categories where slug='footwear')),
  ('women-sandals', 'Women Sandals', 'women sandals', 2, (select id from public.categories where slug='footwear')),
  ('slippers', 'Slippers & Flip-Flops', 'slippers flip flops', 3, (select id from public.categories where slug='footwear')),
  ('kids-shoes', 'Kids Shoes', 'kids shoes', 4, (select id from public.categories where slug='footwear')),
  ('men-watches', 'Men Watches', 'men analog watch', 1, (select id from public.categories where slug='watches')),
  ('women-watches', 'Women Watches', 'women analog watch', 2, (select id from public.categories where slug='watches')),
  ('kids-watches', 'Kids Watches', 'kids watch', 3, (select id from public.categories where slug='watches')),
  ('backpacks', 'Backpacks', 'backpack', 1, (select id from public.categories where slug='bags')),
  ('handbags', 'Handbags', 'women handbag', 2, (select id from public.categories where slug='bags')),
  ('wallets', 'Wallets', 'men wallet', 3, (select id from public.categories where slug='bags')),
  ('sling-bags', 'Sling Bags', 'sling bag', 4, (select id from public.categories where slug='bags')),
  ('smart-watches', 'Smart Watches', 'smartwatch', 1, (select id from public.categories where slug='smartwatches')),
  ('fitness-bands', 'Fitness Bands', 'fitness band', 2, (select id from public.categories where slug='smartwatches'))
on conflict (slug) do update set name = excluded.name, search_query = excluded.search_query, sort = excluded.sort, parent_id = excluded.parent_id;

-- Earrings scraped on 30 Nov were stored under the parent 'jewellery'; move them to the leaf.
update public.products set category_id = (select id from public.categories where slug = 'earrings')
 where category_id = (select id from public.categories where slug = 'jewellery');

drop view if exists public.product_cards cascade;  -- batch_counts depends on it; recreated below
create view public.product_cards with (security_invoker = on) as
with best as (
  select distinct on (o.product_id)
         o.product_id, o.id as offer_id, o.price, o.mrp, o.store_id
  from public.offers o
  where o.in_stock and o.price <= 999
  order by o.product_id, o.price asc, o.last_checked_at desc
),
prev as (
  select b.offer_id,
         (select ph.price from public.price_history ph
           where ph.offer_id = b.offer_id
           order by ph.recorded_at desc, ph.id desc offset 1 limit 1) as prev_price
  from best b
),
store_counts as (
  select o.product_id, count(distinct o.store_id) as store_count
  from public.offers o where o.in_stock and o.price <= 999 group by o.product_id
)
select p.id, p.slug, p.title, p.brand, p.image_url, p.status, p.popularity,
       p.rating, p.rating_count, p.created_at,
       c.slug as category_slug, c.name as category_name,
       coalesce(rc.slug, c.slug) as root_category_slug, coalesce(rc.name, c.name) as root_category_name,
       b.offer_id, b.price, coalesce(b.mrp, b.price) as mrp,
       s.slug as store_slug,
       coalesce(sc.store_count, 1) as store_count,
       greatest(coalesce(pr.prev_price - b.price, 0), 0) as drop,
       exists (select 1 from public.coupons cp
               where cp.store_id = b.store_id and cp.active and cp.min_order <= b.price
                 and (cp.valid_until is null or cp.valid_until > now())) as has_coupon
from public.products p
join best b on b.product_id = p.id
join public.stores s on s.id = b.store_id
left join public.categories c on c.id = p.category_id
left join public.categories rc on rc.id = c.parent_id
left join prev pr on pr.offer_id = b.offer_id
left join store_counts sc on sc.product_id = p.id
where p.status = 'approved';
create view public.batch_counts with (security_invoker = on) as
select l.limit_price, count(pc.id) as product_count
from (values (199), (299), (499), (999)) as l(limit_price)
left join public.product_cards pc on pc.price <= l.limit_price
group by l.limit_price
order by l.limit_price;
grant select on public.product_cards, public.batch_counts to anon, authenticated;
