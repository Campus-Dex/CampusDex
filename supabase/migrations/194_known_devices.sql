-- ============================================================================
-- CampusDex — New-device sign-in alerts (194)
-- ----------------------------------------------------------------------------
-- "A new device signed in to your account" is only useful if it is both
-- accurate and rare. Two decisions carry that:
--
--   * Identity is a COOKIE, not the user agent and not the IP. Every Chrome on
--     Windows shares a user agent, so a UA check would call a stranger's laptop
--     a known device. Mobile IPs change on every tower handover, so an IP check
--     would cry wolf on the bus to campus. A random id in a long-lived cookie is
--     the one thing that actually tracks "this browser, on this machine".
--
--   * The FIRST device is never announced. Telling somebody their only device
--     just signed in — seconds after they signed in on it — teaches them the
--     alert means nothing, and the one that matters gets ignored with the rest.
--
-- Clearing cookies reads as a new device. That is correct rather than a bug: a
-- wiped browser profile is genuinely indistinguishable from a fresh one, and
-- erring toward one extra alert is the right side to err on for a security
-- notice.
-- ============================================================================

create table if not exists public.user_known_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Opaque random id from the browser's cookie. Never derived from anything
  -- about the person, so it identifies a browser and nothing else.
  device_id text not null,
  -- "Chrome on Windows" — for the human reading the alert, never for matching.
  label text,
  last_ip text,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- THE dedupe key: one row per browser per account, which is what makes
-- "have we seen this before" a single atomic upsert rather than a race.
create unique index if not exists user_known_devices_unique_idx
  on public.user_known_devices(user_id, device_id);

create index if not exists user_known_devices_user_idx
  on public.user_known_devices(user_id, last_seen_at desc);

alter table public.user_known_devices enable row level security;

-- A person may see their own devices. Nobody writes through PostgREST — the
-- function below is the only writer, so there is deliberately no insert or
-- update policy.
drop policy if exists "Users view own devices" on public.user_known_devices;
create policy "Users view own devices"
  on public.user_known_devices for select
  using (user_id = (select auth.uid()));

-- ─── Record this sign-in's device ──────────────────────────────────────────
-- Returns true only when the caller should be warned: a browser never seen
-- before, on an account that already had at least one other.
--
-- SECURITY DEFINER and reads auth.uid() itself, matching my_sessions (181):
-- no user id crosses the boundary, so this cannot be aimed at another account.

create or replace function public.note_my_device(
  p_device_id text,
  p_label text,
  p_ip text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_prior integer;
  v_inserted boolean;
begin
  if v_uid is null then
    raise exception 'FORBIDDEN: not signed in';
  end if;
  if coalesce(btrim(p_device_id), '') = '' then
    return false;
  end if;

  -- Counted BEFORE the upsert, so the account's very first device sees zero
  -- and stays silent.
  select count(*) into v_prior
  from public.user_known_devices where user_id = v_uid;

  insert into public.user_known_devices (user_id, device_id, label, last_ip)
  values (v_uid, p_device_id, p_label, p_ip)
  -- Unqualified table name on the left: inside ON CONFLICT DO UPDATE the target
  -- is referenced by its bare name, and the schema-qualified form does not
  -- resolve there.
  on conflict (user_id, device_id) do update
    set last_seen_at = now(),
        last_ip = coalesce(excluded.last_ip, user_known_devices.last_ip),
        label = coalesce(excluded.label, user_known_devices.label)
  -- xmax is 0 on a genuine insert and non-zero when the conflict path updated
  -- an existing row. This is what separates a new browser from a returning one.
  returning (xmax = 0) into v_inserted;

  return v_inserted and v_prior > 0;
end;
$$;

revoke execute on function public.note_my_device(text, text, text) from public, anon;
grant execute on function public.note_my_device(text, text, text) to authenticated;

-- ─── Notification type ─────────────────────────────────────────────────────
-- Same drop-then-recreate as 191, so this stays idempotent and tolerates the
-- auto-generated constraint name.

do $$
declare con_name text;
begin
  select constraint_name into con_name
  from information_schema.table_constraints
  where table_schema = 'public' and table_name = 'notifications'
    and constraint_name like '%notifications_type_check%'
  limit 1;

  if con_name is not null then
    execute 'alter table public.notifications drop constraint ' || quote_ident(con_name);
  end if;
end $$;

alter table public.notifications
  add constraint notifications_type_check
  check (type in (
    'like', 'comment', 'club_invite', 'club_application', 'event_reminder',
    'announcement', 'certificate', 'gvac_window', 'gvac_preference',
    'gvac_allocation', 'gvac_attendance', 'gvac_resource', 'gvac_certificate',
    'gvac_reminder', 'library', 'security'
  ));
