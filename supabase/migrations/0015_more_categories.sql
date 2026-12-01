-- 0015: more categories for <= Rs 999 shopping. 9 new roots + 96 new leaves (54 -> 150 leaves).
-- Every leaf has a search_query used by the scraper on each store (Flipkart/Shopsy/Snapdeal/JioMart filter <= 999 in the
-- URL). No slug overlaps the existing 12 roots / 54 leaves. Idempotent: ON CONFLICT (slug) DO NOTHING, so re-running it
-- (or running it after an admin renamed a category) changes nothing that already exists.
--
-- Root images: existing site photos where one fits; NULL roots get the photo of their most-rated live product from
-- public.category_fill_images() (run at the end of this file, daily by pg_cron, and by `npm run bulk` when it finishes).
-- Until then the web falls back to the logo for a root without an image (web/lib/data.ts), never a broken image.
--
-- Keep scraper/src/lib/categories.ts FALLBACK_LEAVES in sync (it is the offline copy of these rows).

insert into public.categories (slug, name, image_url, sort) values
  ('accessories', 'Accessories', '/img/p-sling-bag.jpg', 13),
  ('gadgets', 'Gadgets', '/img/p-selfie-stick.jpg', 14),
  ('personal-care', 'Personal Care', '/img/ps-hairdryer.webp', 15),
  ('home-living', 'Home & Living', '/img/p-soap-dispenser.jpg', 16),
  ('stationery', 'Stationery', null, 17),
  ('sports-fitness', 'Sports & Fitness', '/img/ps-sneakers.webp', 18),
  ('pet-supplies', 'Pet Supplies', null, 19),
  ('car-bike', 'Car & Bike', null, 20),
  ('baby-care', 'Baby Care', null, 21)
on conflict (slug) do nothing;

insert into public.categories (slug, name, search_query, sort, parent_id)
select v.slug, v.name, v.search_query, v.sort, p.id
from (values
  ('wired-headphones', 'Wired Headphones', 'wired headphones with mic', 10, 'earbuds'),
  ('bluetooth-headphones', 'Bluetooth Headphones', 'bluetooth headphones over ear', 11, 'earbuds'),
  ('mangalsutra', 'Mangalsutra', 'mangalsutra', 10, 'jewellery'),
  ('nose-rings', 'Nose Rings & Pins', 'nose ring nath', 11, 'jewellery'),
  ('maang-tikka', 'Maang Tikka', 'maang tikka', 12, 'jewellery'),
  ('pendants', 'Pendants & Lockets', 'pendant locket', 13, 'jewellery'),
  ('men-jeans', 'Men Jeans', 'men jeans', 10, 'fashion'),
  ('women-jeans', 'Women Jeans', 'women jeans', 11, 'fashion'),
  ('men-track-pants', 'Men Track Pants', 'men track pants', 12, 'fashion'),
  ('men-shorts', 'Men Shorts', 'men shorts', 13, 'fashion'),
  ('men-kurtas', 'Men Kurtas', 'men kurta', 14, 'fashion'),
  ('women-dresses', 'Women Dresses', 'women dress', 15, 'fashion'),
  ('women-nightwear', 'Women Nightwear', 'women nightdress', 16, 'fashion'),
  ('women-palazzos', 'Palazzos & Trousers', 'women palazzo pants', 17, 'fashion'),
  ('chopping-boards', 'Chopping Boards', 'chopping board', 10, 'kitchen'),
  ('kitchen-knives', 'Kitchen Knives', 'kitchen knife set', 11, 'kitchen'),
  ('spice-boxes', 'Spice Boxes & Racks', 'masala box spice rack', 12, 'kitchen'),
  ('dinner-sets', 'Plates & Dinner Sets', 'dinner plates set', 13, 'kitchen'),
  ('coffee-mugs', 'Mugs & Cups', 'coffee mug', 14, 'kitchen'),
  ('cutlery', 'Spoons & Cutlery', 'spoon set cutlery', 15, 'kitchen'),
  ('electric-kettles', 'Electric Kettles', 'electric kettle', 16, 'kitchen'),
  ('vegetable-choppers', 'Vegetable Choppers', 'vegetable chopper manual', 17, 'kitchen'),
  ('camera-lens-protectors', 'Camera Lens Protectors', 'camera lens protector', 10, 'mobile-covers'),
  ('nail-polish', 'Nail Polish', 'nail polish', 10, 'beauty'),
  ('kajal-eyeliner', 'Kajal & Eyeliner', 'kajal eyeliner', 11, 'beauty'),
  ('foundation-compact', 'Foundation & Compact', 'foundation compact powder', 12, 'beauty'),
  ('sunscreen', 'Sunscreen', 'sunscreen spf 50', 13, 'beauty'),
  ('moisturizers', 'Moisturizers & Creams', 'face moisturizer cream', 14, 'beauty'),
  ('shampoo', 'Shampoo & Conditioner', 'shampoo', 15, 'beauty'),
  ('building-blocks', 'Building Blocks', 'building blocks toys', 10, 'toys'),
  ('dolls', 'Dolls & Doll Houses', 'doll for girls', 11, 'toys'),
  ('curtains', 'Curtains', 'door curtain', 10, 'home-decor'),
  ('doormats', 'Doormats', 'door mat', 11, 'home-decor'),
  ('photo-frames', 'Photo Frames', 'photo frame', 12, 'home-decor'),
  ('wall-clocks', 'Wall Clocks', 'wall clock', 13, 'home-decor'),
  ('pillows', 'Pillows', 'pillow', 14, 'home-decor'),
  ('blankets', 'Blankets & Dohars', 'fleece blanket', 15, 'home-decor'),
  ('men-sandals', 'Men Sandals', 'men sandals', 10, 'footwear'),
  ('women-flats', 'Women Flats & Bellies', 'women bellies flats', 11, 'footwear'),
  ('men-formal-shoes', 'Men Formal Shoes', 'men formal shoes', 12, 'footwear'),
  ('digital-watches', 'Digital Watches', 'digital watch', 10, 'watches'),
  ('laptop-bags', 'Laptop Bags', 'laptop bag', 10, 'bags'),
  ('duffel-bags', 'Duffel & Travel Bags', 'duffel bag travel', 11, 'bags'),
  ('travel-pouches', 'Pouches & Organizers', 'travel pouch organizer', 12, 'bags'),
  ('clutches', 'Clutches & Wristlets', 'women clutch', 13, 'bags'),
  ('smartwatch-straps', 'Smartwatch Straps', 'smart watch strap', 10, 'smartwatches'),
  ('sunglasses', 'Sunglasses', 'sunglasses', 10, 'accessories'),
  ('belts', 'Belts', 'men belt leather', 11, 'accessories'),
  ('caps-hats', 'Caps & Hats', 'cap for men', 12, 'accessories'),
  ('hair-accessories', 'Hair Accessories', 'hair clips for women', 13, 'accessories'),
  ('stoles-scarves', 'Stoles & Scarves', 'women stole scarf', 14, 'accessories'),
  ('umbrellas', 'Umbrellas', 'umbrella', 15, 'accessories'),
  ('power-banks', 'Power Banks', 'power bank 10000mah', 10, 'gadgets'),
  ('computer-mouse', 'Mouse', 'wireless mouse', 11, 'gadgets'),
  ('keyboards', 'Keyboards', 'usb keyboard', 12, 'gadgets'),
  ('pendrives', 'Pen Drives', 'pendrive 64gb', 13, 'gadgets'),
  ('memory-cards', 'Memory Cards', 'micro sd memory card', 14, 'gadgets'),
  ('selfie-sticks-tripods', 'Selfie Sticks & Tripods', 'selfie stick tripod', 15, 'gadgets'),
  ('ring-lights', 'Ring Lights', 'ring light', 16, 'gadgets'),
  ('trimmers', 'Trimmers', 'beard trimmer for men', 10, 'personal-care'),
  ('hair-dryers', 'Hair Dryers', 'hair dryer', 11, 'personal-care'),
  ('hair-straighteners', 'Straighteners & Curlers', 'hair straightener', 12, 'personal-care'),
  ('razors', 'Razors & Shaving', 'razor for men', 13, 'personal-care'),
  ('beard-care', 'Beard Care', 'beard oil', 14, 'personal-care'),
  ('bath-body', 'Bath & Body', 'body wash shower gel', 15, 'personal-care'),
  ('massagers', 'Massagers', 'body massager', 16, 'personal-care'),
  ('bathroom-accessories', 'Bathroom Accessories', 'bathroom accessories set', 10, 'home-living'),
  ('cleaning-supplies', 'Cleaning Supplies', 'cleaning mop', 11, 'home-living'),
  ('storage-organizers', 'Storage & Organizers', 'storage organizer box', 12, 'home-living'),
  ('hangers', 'Hangers', 'cloth hangers', 13, 'home-living'),
  ('led-bulbs', 'LED Bulbs', 'led bulb', 14, 'home-living'),
  ('emergency-lights', 'Emergency Lights & Torches', 'rechargeable emergency light', 15, 'home-living'),
  ('tool-kits', 'Tools & Tool Kits', 'screwdriver tool kit', 16, 'home-living'),
  ('pens', 'Pens', 'pen set', 10, 'stationery'),
  ('notebooks-diaries', 'Notebooks & Diaries', 'diary notebook', 11, 'stationery'),
  ('art-supplies', 'Art Supplies', 'colour pencils sketch pens', 12, 'stationery'),
  ('desk-organizers', 'Desk Organizers', 'desk organizer pen stand', 13, 'stationery'),
  ('calculators', 'Calculators', 'calculator', 14, 'stationery'),
  ('yoga-mats', 'Yoga Mats', 'yoga mat', 10, 'sports-fitness'),
  ('dumbbells', 'Dumbbells', 'dumbbells set', 11, 'sports-fitness'),
  ('resistance-bands', 'Resistance Bands', 'resistance band', 12, 'sports-fitness'),
  ('skipping-ropes', 'Skipping Ropes', 'skipping rope', 13, 'sports-fitness'),
  ('badminton', 'Badminton', 'badminton racket', 14, 'sports-fitness'),
  ('shaker-bottles', 'Shakers & Gym Bottles', 'protein shaker bottle', 15, 'sports-fitness'),
  ('dog-food', 'Dog Food', 'dog food', 10, 'pet-supplies'),
  ('cat-food', 'Cat Food', 'cat food', 11, 'pet-supplies'),
  ('pet-toys', 'Pet Toys', 'dog toys', 12, 'pet-supplies'),
  ('pet-collars-leashes', 'Collars & Leashes', 'dog collar leash', 13, 'pet-supplies'),
  ('car-mobile-holders', 'Car Phone Mounts', 'car mobile holder', 10, 'car-bike'),
  ('car-chargers', 'Car Chargers', 'car charger', 11, 'car-bike'),
  ('car-perfumes', 'Car Perfumes', 'car perfume', 12, 'car-bike'),
  ('bike-covers', 'Bike Covers', 'bike cover', 13, 'car-bike'),
  ('baby-diapers', 'Diapers', 'baby diapers', 10, 'baby-care'),
  ('baby-wipes', 'Baby Wipes', 'baby wipes', 11, 'baby-care'),
  ('baby-feeding-bottles', 'Feeding Bottles', 'baby feeding bottle', 12, 'baby-care'),
  ('baby-skincare', 'Baby Skincare', 'baby lotion shampoo', 13, 'baby-care')
) as v(slug, name, search_query, sort, parent_slug)
join public.categories p on p.slug = v.parent_slug and p.parent_id is null
on conflict (slug) do nothing;

-- Roots (and leaves) without an image get the photo of their most-rated live product. Never overwrites an image.
create or replace function public.category_fill_images() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update categories c set image_url = pick.image_url
    from (
      select distinct on (coalesce(cat.parent_id, cat.id)) coalesce(cat.parent_id, cat.id) as root_id, p.image_url
        from products p
        join categories cat on cat.id = p.category_id
       where p.status = 'approved' and p.image_url like 'https://%'
         and exists (select 1 from offers o where o.product_id = p.id and o.in_stock)
       order by coalesce(cat.parent_id, cat.id), p.rating_count desc, p.popularity desc, p.id
    ) pick
   where c.id = pick.root_id and c.parent_id is null and c.image_url is null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.category_fill_images() from public, anon, authenticated;
grant execute on function public.category_fill_images() to service_role;

select public.category_fill_images();

do $$
begin
  perform cron.unschedule('category-fill-images') where exists (select 1 from cron.job where jobname = 'category-fill-images');
  perform cron.schedule('category-fill-images', '40 22 * * *', 'select public.category_fill_images()');  -- 04:10 IST
exception when others then
  raise notice 'pg_cron not available (%). Run select public.category_fill_images() after crawls instead.', sqlerrm;
end $$;
