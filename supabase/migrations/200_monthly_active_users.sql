-- Monthly active users for the admin Overview chart. Same definition of
-- "active" as active_user_counts (migration 174): a distinct user_id in
-- activity_logs. Months are bucketed in IST, and empty months come back as 0
-- so the chart always has one point per month (current month included).

create or replace function public.monthly_active_users(months integer default 12)
returns table (month date, users integer)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if not public.has_role('admin') then
    raise exception 'Unauthorized';
  end if;

  return query
  with m as (
    select generate_series(
      date_trunc('month', now() at time zone 'Asia/Kolkata') - ((months - 1) || ' months')::interval,
      date_trunc('month', now() at time zone 'Asia/Kolkata'),
      interval '1 month'
    )::date as month
  )
  select m.month, count(distinct l.user_id)::integer
  from m
  left join public.activity_logs l
    on date_trunc('month', l.created_at at time zone 'Asia/Kolkata')::date = m.month
  where l.created_at is null
     or l.created_at > date_trunc('month', now() at time zone 'Asia/Kolkata') - ((months - 1) || ' months')::interval
  group by m.month
  order by m.month;
end;
$$;

revoke execute on function public.monthly_active_users(integer) from public, anon;
grant execute on function public.monthly_active_users(integer) to authenticated;
