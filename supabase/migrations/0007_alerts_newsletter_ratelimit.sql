-- 0007: rate limiting for public forms, newsletter subscribers, alert status.

create table if not exists public.rate_limits (
  id         bigint generated always as identity primary key,
  ip         text not null,
  action     text not null,
  created_at timestamptz not null default now()
);
create index if not exists rate_limits_lookup_idx on public.rate_limits (action, ip, created_at desc);
alter table public.rate_limits enable row level security; -- service role only

-- Returns true and records the hit when the IP is under the limit for this action in the last hour.
create or replace function public.rate_limit_hit(p_ip text, p_action text, p_max int)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from rate_limits where created_at < now() - interval '1 day';
  select count(*) into n from rate_limits
   where ip = p_ip and action = p_action and created_at > now() - interval '1 hour';
  if n >= p_max then return false; end if;
  insert into rate_limits (ip, action) values (p_ip, p_action);
  return true;
end $$;
revoke all on function public.rate_limit_hit(text, text, int) from public, anon, authenticated;

create table if not exists public.subscribers (
  id                uuid primary key default gen_random_uuid(),
  email             text not null unique,
  consent_at        timestamptz not null default now(),
  confirmed         boolean not null default false,
  unsubscribe_token uuid not null default gen_random_uuid(),
  created_at        timestamptz not null default now()
);
alter table public.subscribers enable row level security; -- service role only

-- Alerts are stored but no sender exists yet; consent time recorded for DPDP.
alter table public.alerts add column if not exists consent_at timestamptz;
