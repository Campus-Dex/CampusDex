-- Row-level backing for the Active Users page. Same reason as 174: the grouping
-- (one row per user, with their action count and last action) is not expressible
-- in PostgREST, and the raw rows would blow past the 1000-row response cap.

create or replace function public.active_users_detail(days integer default 7)
returns table (
  id uuid,
  full_name text,
  username text,
  avatar_url text,
  role text,
  department text,
  college text,
  roll_no text,
  actions integer,
  last_active timestamptz,
  last_action text
)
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
    p.id, p.full_name, p.username, p.avatar_url, p.role,
    p.department, p.college, p.roll_no,
    count(*)::integer,
    max(l.created_at),
    (array_agg(l.description order by l.created_at desc))[1]
  from public.activity_logs l
  join public.profiles p on p.id = l.user_id
  where l.created_at > now() - (greatest(days, 1) * interval '1 day')
  group by p.id
  order by max(l.created_at) desc;
end;
$$;

grant execute on function public.active_users_detail(integer) to authenticated;
