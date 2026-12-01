-- Part 5: delivery rules per store + price-history compaction (only touches rows older than 180 days).

-- 1) Delivery charge rules. Stores do not publish delivery charges in listings, so these are admin-entered
--    estimates: free above free_above, otherwise fee. A missing row or null fee = unknown (no estimate shown).
create table if not exists public.store_delivery_rules (
  store_id    smallint primary key references public.stores(id) on delete cascade,
  free_above  numeric(10,2) check (free_above >= 0),
  fee         numeric(10,2) check (fee >= 0),
  note        text,
  updated_at  timestamptz not null default now()
);
alter table public.store_delivery_rules enable row level security;
drop policy if exists "public read delivery rules" on public.store_delivery_rules;
create policy "public read delivery rules" on public.store_delivery_rules for select using (true);

-- 2) Price history retention. Size on 2026-12-01: 11 MB / 73k rows (rows are written only on a price change),
--    so nothing needs deleting yet. This keeps growth bounded later: for rows older than p_days, keep only the
--    last row per offer per day. Runs monthly; a no-op until history is older than 180 days.
create or replace function public.compact_price_history(p_days int default 180)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with ranked as (
    select id, row_number() over (partition by offer_id, (recorded_at at time zone 'Asia/Kolkata')::date
                                  order by recorded_at desc) rn
    from public.price_history
    where recorded_at < now() - make_interval(days => p_days)
  )
  delete from public.price_history ph using ranked r where ph.id = r.id and r.rn > 1;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.compact_price_history(int) from public, anon, authenticated;

do $$ begin
  perform cron.unschedule('compact-price-history') where exists (select 1 from cron.job where jobname = 'compact-price-history');
  perform cron.schedule('compact-price-history', '30 21 1 * *', 'select public.compact_price_history(180)');
end $$;

-- 3) Title updates (scraper): re-match helper unchanged (public.match_products). Nothing needed here.
