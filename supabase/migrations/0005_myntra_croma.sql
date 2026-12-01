-- Adds Myntra and Croma as stores (scraped via web /api/scrape/myntra on Vercel bom1).
-- ids 5 and 6 match web/lib/stores.ts. Safe to run twice.
insert into public.stores (id, slug, name, color)
values (5, 'myntra', 'Myntra', '#FF3F6C'),
       (6, 'croma',  'Croma',  '#12C2A8')
on conflict do nothing;
select setval(pg_get_serial_sequence('public.stores', 'id'), greatest((select max(id) from public.stores), 6));
