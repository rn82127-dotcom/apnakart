-- Reclaim space on DB1 after 0016_slim_db1.sql (or any big delete/update). Run in a quiet hour (02:00-05:00 IST).
--
-- STEP 1 (always, safe while the site runs): plain VACUUM marks the dead rows of the 0016 backfill as free space.
-- The files keep their size, but new products reuse that space, so the size guard (max_db_mb) is not reached early.
-- Run each line on its own (VACUUM cannot run inside a transaction block; the SQL editor runs one statement fine).
vacuum (analyze) public.products;
vacuum (analyze) public.offers;
vacuum (analyze) public.product_match;
vacuum (analyze) public.product_cards_mv;

-- STEP 2 (optional, gives the space back to the 500 MB quota): VACUUM FULL rewrites the table and its indexes.
-- It takes an ACCESS EXCLUSIVE lock: the table cannot be read while it runs, so product pages / listings wait.
-- Measured sizes on 2026-12-01 (68.5k products): products ~81 MB -> ~70 MB, about 30-60 s; offers ~30 MB, ~10-20 s.
-- Needs free disk for one full copy of the table (fine below ~400 MB). Run ONE statement at a time, check the site,
-- then the next one. Skip product_cards_mv: 0016 rebuilt it from scratch.
-- vacuum full public.products;
-- vacuum full public.offers;
-- vacuum full public.product_match;

-- Check before/after (MB):
-- select relname, pg_total_relation_size(oid) / 1048576 as mb from pg_class
--  where relname in ('products', 'offers', 'product_match', 'product_cards_mv') order by 2 desc;
-- select public.db_size_mb();
