-- Event rewards move from "the moment you touch the event" to "after the event
-- is over, and only if you actually attended".
--
-- Before: +5 XP fired on registration (trigger below), and the +30 XP/+30 CC
-- attendance award fired at scan time — i.e. during the event.
-- After: registration pays nothing, and attendance pays out from
-- settle_event_rewards(), which the API worker's hourly cron calls.

-- 1. Registering for an event no longer pays anything.
drop trigger if exists on_event_register_award_xp on public.event_registrations;
drop function if exists public.award_xp_on_event_register();

-- 2. Payout marker. Also the double-pay guard: one settle per event, ever.
alter table public.events add column if not exists rewards_settled_at timestamptz;

-- Everything that already ended was paid out under the old scan-time rules, so
-- mark it settled — otherwise the first cron run would pay all of it a second time.
update public.events set rewards_settled_at = now() where end_date < now() and rewards_settled_at is null;

-- 3. The sweep. Amounts and streak rules are lifted from the old
--    awardAttendanceXP() in src/actions/events.ts, which this replaces.
--    increment_xp/increment_cc already refuse staff, so only the streak
--    bookkeeping needs its own staff check.
create or replace function public.settle_event_rewards()
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  ev record;
  att record;
  vol record;
  settled integer := 0;
  streak integer;
  bonus integer;
begin
  for ev in
    select id, coalesce(checkin_only, false) as checkin_only
    from public.events
    where end_date < now()
      and rewards_settled_at is null
      and coalesce(status, '') <> 'rejected'
  loop
    -- Attendees. checkin_only events pay on the check-in row; everything else
    -- needs a check-out, same condition the scanner used to award on.
    -- NB: event_attendees has no check_out_time column (the app writes one, and
    -- PostgREST drops it) — check-outs only ever land in event_daily_attendance.
    for att in
      select a.user_id, p.role, p.event_streak, p.last_event_date
      from public.event_attendees a
      join public.profiles p on p.id = a.user_id
      where a.event_id = ev.id
        and (
          ev.checkin_only
          or exists (
            select 1 from public.event_daily_attendance d
            where d.event_id = ev.id
              and d.user_id = a.user_id
              and d.check_out_time is not null
          )
        )
    loop
      if att.role in ('admin', 'superadmin', 'super_admin', 'faculty') then
        continue;
      end if;

      -- Attended another event within 14 days => streak continues.
      if att.last_event_date is not null
         and att.last_event_date > now() - interval '14 days' then
        streak := coalesce(att.event_streak, 0) + 1;
      else
        streak := 1;
      end if;

      bonus := case when streak >= 3 then 50 * streak else 0 end;

      update public.profiles
         set event_streak = streak,
             last_event_date = now()
       where id = att.user_id;

      perform public.increment_xp(att.user_id, 30, 'Attended an event (Present)', 'event', ev.id);
      perform public.increment_cc(att.user_id, 30, 'Event Attendance Reward');

      if bonus > 0 then
        perform public.increment_xp(att.user_id, bonus, 'Event Streak x' || streak || '!', 'event', ev.id);
        perform public.increment_cc(att.user_id, bonus, 'Event Streak x' || streak || '!');
      end if;
    end loop;

    -- Volunteers, same check-in/check-out split.
    for vol in
      select v.user_id
      from public.event_volunteers v
      where v.event_id = ev.id
        and (case when ev.checkin_only then v.check_in_time else v.check_out_time end) is not null
    loop
      perform public.increment_xp(vol.user_id, 50, 'Volunteered at event', 'event', ev.id);
      perform public.increment_cc(vol.user_id, 50, 'Volunteer Reward');
    end loop;

    update public.events set rewards_settled_at = now() where id = ev.id;
    settled := settled + 1;
  end loop;

  return settled;
end;
$$;

-- Only the cron (service_role) may run this. No anon/authenticated grant.
revoke execute on function public.settle_event_rewards() from public;
