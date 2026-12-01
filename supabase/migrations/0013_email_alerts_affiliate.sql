-- 0013: email alerts (double opt-in, delivery log, one-click unsubscribe) and per-store affiliate providers.

-- One row per email address: double opt-in state and the unsubscribe token used in every email.
create table if not exists public.alert_emails (
  email             text primary key,
  confirm_token     uuid not null default gen_random_uuid() unique,
  unsubscribe_token uuid not null default gen_random_uuid() unique,
  confirmed_at      timestamptz,
  unsubscribed_at   timestamptz,
  confirm_sent_at   timestamptz,
  created_at        timestamptz not null default now()
);
alter table public.alert_emails enable row level security; -- service role only

alter table public.alerts add column if not exists out_of_stock_seen boolean not null default false;

-- Every email we try to send. (alert_id, kind) is unique, so an alert never sends the same email twice.
create table if not exists public.alert_deliveries (
  id              bigserial primary key,
  alert_id        uuid references public.alerts(id) on delete cascade,
  email           text not null,
  kind            text not null check (kind in ('confirm', 'price', 'back_in_stock')),
  status          text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  attempts        int not null default 0,
  last_error      text,
  provider        text,
  provider_id     text,
  price           numeric(10,2),
  next_attempt_at timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  sent_at         timestamptz
);
create unique index if not exists alert_deliveries_once on public.alert_deliveries (alert_id, kind) where alert_id is not null;
create index if not exists alert_deliveries_due on public.alert_deliveries (next_attempt_at) where status <> 'sent';
alter table public.alert_deliveries enable row level security; -- service role only
revoke all on public.alert_emails, public.alert_deliveries from anon, authenticated;

-- Queues price / back-in-stock emails. Uses product_cards_mv, which only holds fresh, in-stock offers
-- (stale prices are already filtered out), so "price" means the current best fresh in-stock price.
create or replace function public.alerts_queue_due() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n_price int; n_stock int;
begin
  -- Remember which back-in-stock alerts have seen the product out of stock (no live card).
  update alerts a set out_of_stock_seen = true
   where a.active and a.back_in_stock and not a.out_of_stock_seen
     and not exists (select 1 from product_cards_mv c where c.id = a.product_id);

  with due as (
    select a.id, a.email, c.price
      from alerts a
      join alert_emails e on e.email = a.email and e.confirmed_at is not null and e.unsubscribed_at is null
      join product_cards_mv c on c.id = a.product_id
     where a.active and a.triggered_at is null and c.price <= a.target_price
  ), ins as (
    insert into alert_deliveries (alert_id, email, kind, price)
    select id, email, 'price', price from due
    on conflict do nothing
    returning alert_id
  )
  update alerts a set active = false, triggered_at = now() from ins where a.id = ins.alert_id;
  get diagnostics n_price = row_count;

  with due as (
    select a.id, a.email, c.price
      from alerts a
      join alert_emails e on e.email = a.email and e.confirmed_at is not null and e.unsubscribed_at is null
      join product_cards_mv c on c.id = a.product_id
     where a.active and a.back_in_stock and a.out_of_stock_seen
  ), ins as (
    insert into alert_deliveries (alert_id, email, kind, price)
    select id, email, 'back_in_stock', price from due
    on conflict do nothing
    returning alert_id
  )
  update alerts a set out_of_stock_seen = false from ins where a.id = ins.alert_id;
  get diagnostics n_stock = row_count;

  return jsonb_build_object('price', n_price, 'back_in_stock', n_stock);
end $$;
revoke all on function public.alerts_queue_due() from public, anon, authenticated;

-- Affiliate provider per store. Templates use {url} (URL-encoded store link). Editable in Admin > Settings.
insert into public.settings (key, value) values ('affiliate', '{
  "stores": {"flipkart": "cuelinks", "shopsy": "cuelinks", "snapdeal": "cuelinks", "jiomart": "cuelinks", "myntra": "cuelinks", "croma": "cuelinks", "amazon": "none"},
  "cuelinks": {"cid": "339420"},
  "inrdeals": {"template": ""},
  "admitad": {"template": ""}
}'::jsonb) on conflict (key) do nothing;

-- Results of the admin affiliate link checker.
create table if not exists public.affiliate_checks (
  id         bigserial primary key,
  store_id   smallint references public.stores(id) on delete cascade,
  offer_id   uuid,
  provider   text,
  start_url  text,
  final_url  text,
  hops       jsonb not null default '[]'::jsonb,
  ok         boolean not null,
  reason     text,
  checked_at timestamptz not null default now()
);
create index if not exists affiliate_checks_store_time_idx on public.affiliate_checks (store_id, checked_at desc);
alter table public.affiliate_checks enable row level security; -- service role only
revoke all on public.affiliate_checks from anon, authenticated;
