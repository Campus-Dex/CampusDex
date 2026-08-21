-- Active-user counts for the admin Overview. PostgREST cannot express
-- count(distinct ...), and fetching the raw rows to dedupe in JS would hit the
-- 1000-row response cap (the 30d window is already ~2.4k rows), so the count
-- happens here. One scan of the 30d window covers all three windows.

create or replace function public.active_user_counts()
returns table (day integer, week integer, month integer)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if not public.has_role('admin') then
    raise exception 'Unauthorized';
  end if;

  return query
  select
    count(distinct user_id) filter (where created_at > now() - interval '1 day')::integer,
    count(distinct user_id) filter (where created_at > now() - interval '7 days')::integer,
    count(distinct user_id)::integer
  from public.activity_logs
  where created_at > now() - interval '30 days';
end;
$$;

grant execute on function public.active_user_counts() to authenticated;
