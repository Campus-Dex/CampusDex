-- ============================================================================
-- CampusDex — Due-date reminders (192)
-- ----------------------------------------------------------------------------
-- The reminder sweep shares the hourly cron with the fine accrual, so it will
-- run ~24 times for every day it is meant to notify once. Sending a student
-- the same "due tomorrow" push 24 times would be worse than not sending it at
-- all, so the log below is the dedupe key: one row per (loan, event, day),
-- unique, and the insert that claims it is what earns the right to notify.
--
-- Reminder text is built in TypeScript (api-worker) where the fine maths
-- already lives; this function only claims the slot, writes the in-app
-- notification, and reports back who was genuinely new so the worker knows
-- which devices to push to.
-- ============================================================================

create table if not exists public.library_notification_log (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.library_loans(id) on delete cascade,
  event_key text not null,
  on_date date not null,
  created_at timestamptz not null default now()
);

-- THE dedupe key. Same shape and same reasoning as the accrual index in 189.
create unique index if not exists library_notification_log_once_idx
  on public.library_notification_log(loan_id, event_key, on_date);

create index if not exists library_notification_log_date_idx
  on public.library_notification_log(on_date);

alter table public.library_notification_log enable row level security;

-- Bookkeeping for the cron. Nobody reads it from the app; service_role
-- bypasses RLS, so no policy is needed and none is granted.

create or replace function public.library_record_reminders(p_rows jsonb)
returns table (notified_user_id uuid, notified_title text, notified_message text)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with input as (
    select (r->>'loan_id')::uuid  as loan_id,
           r->>'event_key'        as event_key,
           (r->>'on_date')::date  as on_date,
           (r->>'user_id')::uuid  as user_id,
           r->>'title'            as title,
           r->>'message'          as message
    from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
  ),
  -- Claiming the slot and sending are one transaction: if the notification
  -- insert fails, the claim rolls back with it and the next run retries.
  claimed as (
    insert into public.library_notification_log (loan_id, event_key, on_date)
    select loan_id, event_key, on_date from input
    on conflict do nothing
    returning loan_id, event_key, on_date
  ),
  fresh as (
    select i.*
    from input i
    join claimed c
      on c.loan_id = i.loan_id and c.event_key = i.event_key and c.on_date = i.on_date
  ),
  sent as (
    insert into public.notifications (user_id, type, title, message, link)
    select f.user_id, 'library', f.title, f.message, '/library' from fresh f
    returning user_id, title, message
  )
  select s.user_id, s.title, s.message from sent s;
end;
$$;

revoke execute on function public.library_record_reminders(jsonb) from public, anon, authenticated;
grant execute on function public.library_record_reminders(jsonb) to service_role;
