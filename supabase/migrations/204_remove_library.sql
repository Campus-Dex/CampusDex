-- Remove the library system.
--
-- DESTRUCTIVE, and deliberately narrow. What it deletes:
--   * the 15 public.library_* tables and everything in them
--   * the library functions, sequences and the library_book_availability view
--   * public.notifications rows with type = 'library'
--   * public.memberships rows with role = 'librarian'
--   * public.role_permissions rows for library.* or the librarian role
--   * the single public.app_roles row for 'librarian'
--
-- What it does NOT delete, ever:
--   * NO user is deleted. auth.users is never written to.
--   * NO profile row is deleted. Profiles with role = 'librarian' are UPDATED
--     to 'user' -- the row, its id, name, email and history all stay.
--   * NO notification of any other type, and no event, club, post, wallet, XP,
--     academic or membership row belonging to a surviving role.
--
-- Two things enforce that rather than just promising it:
--   1. No DROP uses CASCADE. If some object outside the library depends on a
--      library table, Postgres ABORTS instead of silently destroying it.
--   2. Section 7 re-counts users, profiles and every non-library row class and
--      raises if any of them moved. The whole script runs as one implicit
--      transaction, so a raise rolls back everything above it.
--
-- Run supabase/exports/library_preflight.sql first, and keep the CSVs from
-- library_export.sql. Migrations 184-193 are left on disk unedited: they are
-- applied history. This is the forward fix.

-- --- 0. Record the "must not change" numbers -------------------------------

create temp table _library_removal_before as
select
  (select count(*) from auth.users)                                   as auth_users,
  (select count(*) from public.profiles)                              as profiles,
  (select count(*) from public.notifications
     where type is distinct from 'library')                           as other_notifications,
  (select count(*) from public.memberships
     where role is distinct from 'librarian')                         as other_memberships,
  (select count(*) from public.role_permissions
     where permission not like 'library.%'
       and role is distinct from 'librarian')                         as other_role_permissions,
  (select count(*) from public.app_roles
     where role is distinct from 'librarian')                         as other_app_roles;

-- --- 1. Move people off the librarian role ---------------------------------
-- UPDATE, not delete. The account survives in full; only its role string
-- changes. 'user' rather than 'student' because it is the minimal-access base
-- role, and a retired desk account should not silently gain a student surface.

update public.profiles set role = 'user' where role = 'librarian';

-- Remember who they were before the membership rows go, so the repair below
-- touches only them. A plain CTE cannot do this: the delete and the not-exists
-- check would read one snapshot, and the deleted row would still look live.
create temp table _ex_librarians as
select distinct user_id from public.memberships where role = 'librarian';

-- Hard delete, not 197's soft revoke: a revoked row still carries
-- role = 'librarian' and would block the app_roles delete below on the FK.
-- Scoped to that one role -- no other membership is read or written.
delete from public.memberships where role = 'librarian';

-- Anyone whose only primary membership was the librarian one now has none,
-- which is the condition 197's own parity check (c) flags. Give exactly those
-- users the default back. Users who legitimately have no primary membership
-- are not in _ex_librarians and are left alone.
insert into public.memberships (user_id, role, org_unit_id, is_primary)
select e.user_id, 'student', null, true
from _ex_librarians e
where not exists (
  select 1 from public.memberships m
  where m.user_id = e.user_id and m.is_primary and m.revoked_at is null
)
on conflict do nothing;

drop table _ex_librarians;

-- --- 2. Permission rows and the role itself --------------------------------
-- Covers the named verbs (195:173, 195:250-254, 196:113-117) and the CRUD
-- cells 197's grid generated from them. `role = 'librarian'` also takes that
-- role's report.view and student.view_scoped rows -- correct, because the role
-- is going; no other role's grants match either predicate.

delete from public.role_permissions
where permission like 'library.%' or role = 'librarian';

delete from public.app_roles where role = 'librarian';

-- --- 3. Library notifications ----------------------------------------------
-- Written by library_promote_next / library_expire_reservations /
-- library_record_reminders. Must go before the CHECK is narrowed in step 6.
-- Equality on type, so no other notification is in range.

delete from public.notifications where type = 'library';

-- --- 4. The view and the 15 tables -----------------------------------------
-- NO CASCADE. All 15 drop in one statement, which resolves the internal FK
-- cycle (library_loans.fulfilled_reservation_id <-> library_reservations)
-- without it. Their own RLS policies, indexes and triggers go with them.
--
-- If this errors with "cannot drop ... because other objects depend on it",
-- do NOT add cascade. That error is the safety net working: read what it
-- names, and handle that object deliberately.

drop view if exists public.library_book_availability;

drop table if exists
  public.library_clearances,
  public.library_stock_scans,
  public.library_stock_takes,
  public.library_notification_log,
  public.library_fine_ledger,
  public.library_reservations,
  public.library_loans,
  public.library_copies,
  public.library_books,
  public.library_categories,
  public.library_circulation_rules,
  public.library_closures,
  public.library_member_profiles,
  public.library_settings,
  public.library_issues;

-- --- 5. Functions and sequences --------------------------------------------
-- Built from pg_proc rather than 16 literal signatures: several were redefined
-- across 189/190/191, and a stale overload would survive a hand-written list.
-- This also catches anything hand-added to the live database that never made
-- it into a migration file. Still no cascade.

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and (p.proname like 'library%' or p.proname = 'is_library_staff')
  loop
    execute 'drop function if exists ' || r.sig;
  end loop;
end $$;

-- Standalone `create sequence`, not serial columns, so these do NOT die with
-- the tables above.
drop sequence if exists public.library_accession_seq;
drop sequence if exists public.library_receipt_seq;

-- --- 6. Narrow the two shared CHECK constraints ----------------------------
-- Same drop-then-recreate DO block 184 and 203 use, so the auto-generated
-- constraint name is tolerated and a re-run is a no-op. Constraints only --
-- no row in either table is touched here.

do $$
declare con_name text;
begin
  select constraint_name into con_name
  from information_schema.table_constraints
  where table_schema = 'public'
    and table_name = 'profiles'
    and constraint_name like '%profiles_role_check%'
  limit 1;

  if con_name is not null then
    execute 'alter table public.profiles drop constraint ' || quote_ident(con_name);
  end if;
end $$;

-- 184's list, minus 'librarian'.
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('user', 'student', 'alumni', 'faculty', 'club_leader', 'admin', 'superadmin'));

do $$
declare con_name text;
begin
  select constraint_name into con_name
  from information_schema.table_constraints
  where table_schema = 'public'
    and table_name = 'notifications'
    and constraint_name like '%notifications_type_check%'
  limit 1;

  if con_name is not null then
    execute 'alter table public.notifications drop constraint ' || quote_ident(con_name);
  end if;
end $$;

-- 194's list (the current definition, not 191's), minus 'library'.
alter table public.notifications
  add constraint notifications_type_check
  check (type in (
    'like', 'comment', 'club_invite', 'club_application', 'event_reminder',
    'announcement', 'certificate', 'gvac_window', 'gvac_preference',
    'gvac_allocation', 'gvac_attendance', 'gvac_resource', 'gvac_certificate',
    'gvac_reminder', 'security'
  ));

-- --- 7. Prove nothing else was touched -------------------------------------
-- Any raise here rolls the entire script back, library tables included.

do $$
declare b record;
begin
  select * into b from _library_removal_before;

  if (select count(*) from auth.users) <> b.auth_users then
    raise exception 'ABORT: auth.users changed (% -> %). Rolling back.',
      b.auth_users, (select count(*) from auth.users);
  end if;

  if (select count(*) from public.profiles) <> b.profiles then
    raise exception 'ABORT: profiles row count changed (% -> %). Rolling back.',
      b.profiles, (select count(*) from public.profiles);
  end if;

  if (select count(*) from public.notifications) <> b.other_notifications then
    raise exception 'ABORT: non-library notifications changed (% -> %). Rolling back.',
      b.other_notifications, (select count(*) from public.notifications);
  end if;

  if (select count(*) from public.memberships) < b.other_memberships then
    raise exception 'ABORT: lost non-librarian memberships (% -> %). Rolling back.',
      b.other_memberships, (select count(*) from public.memberships);
  end if;

  if (select count(*) from public.role_permissions) <> b.other_role_permissions then
    raise exception 'ABORT: non-library role_permissions changed (% -> %). Rolling back.',
      b.other_role_permissions, (select count(*) from public.role_permissions);
  end if;

  if (select count(*) from public.app_roles) <> b.other_app_roles then
    raise exception 'ABORT: app_roles beyond librarian changed (% -> %). Rolling back.',
      b.other_app_roles, (select count(*) from public.app_roles);
  end if;

  raise notice 'OK: % users, % profiles and all non-library rows intact.',
    b.auth_users, b.profiles;
end $$;

drop table _library_removal_before;
