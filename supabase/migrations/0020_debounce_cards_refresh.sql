-- 0020: debounce product_cards_mv refreshes.
-- Every scraper batch asked for a refresh; each one takes 20-60 s on the free instance and slows every
-- site query while it runs, so the site timed out during scrapes. Requests within 20 minutes of the last
-- finished refresh are now skipped (the hourly job at :50 picks the changes up). Admin edits pass
-- p_force => true so they still show at once.
drop function if exists public.request_product_cards_refresh();

create or replace function public.request_product_cards_refresh(p_force boolean default false)
returns text language plpgsql security definer set search_path = public, cron as $$
declare last_end timestamptz;
begin
  if public.product_cards_refresh_pending() then
    return 'pending';
  end if;
  if not p_force then
    select max(end_time) into last_end from cron.job_run_details
     where status = 'succeeded' and command like '%refresh_product_cards%';
    if last_end is not null and last_end > now() - interval '20 minutes' then
      return 'skipped';
    end if;
  end if;
  begin
    perform cron.schedule('refresh-product-cards-now', '3 seconds', 'select public.refresh_product_cards_once()');
    return 'scheduled';
  exception when others then
    perform public.refresh_product_cards();
    return 'refreshed';
  end;
end $$;

revoke all on function public.request_product_cards_refresh(boolean) from public, anon;
grant execute on function public.request_product_cards_refresh(boolean) to service_role;
