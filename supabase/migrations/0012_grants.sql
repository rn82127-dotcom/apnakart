-- 0012: new Supabase projects no longer auto-grant public tables to the API roles. RLS still applies.
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
revoke all on public.clicks, public.product_views, public.price_history_queue from anon, authenticated;
revoke all on public.price_history from anon, authenticated;
grant select on public.price_history to anon, authenticated;
