-- Per-module CRUD, and revoking a role without destroying the record of it.
--
-- Two gaps this closes:
--
--   1. Eight of nineteen modules had exactly one verb ('hostel.manage',
--      'transport.manage', ...), so those personas were all-or-nothing. There
--      was no way to say "Hostel Warden may read but their deputy may write".
--
--   2. revokeMembership() DELETEd the row. Access ended, and so did any record
--      that the person had ever held the role. A membership is a fact about
--      the past as much as a permission for the present.
--
-- Deliberately NOT here: anything that removes a role on its own. No expiry
-- sweep, no scheduled demotion, no background job. Ending someone's access is
-- an administrator's decision, taken deliberately, and it is always reversible.
--
-- NON-DESTRUCTIVE: adds three columns and a lot of role_permissions rows.
-- Rebuilds three unique indexes (dropping an index is not dropping data). No
-- table, column or row is deleted.

-- ---------------------------------------------------------------------------
-- 1. Soft revoke
-- ---------------------------------------------------------------------------

alter table public.memberships
  add column if not exists revoked_at timestamptz,
  add column if not exists revoked_by uuid references public.profiles(id) on delete set null,
  add column if not exists revoke_reason text;

create index if not exists memberships_live_idx
  on public.memberships(user_id) where revoked_at is null;

-- Uniqueness must cover LIVE grants only. Without this, re-granting a role
-- someone previously held would collide with the revoked row — you could
-- revoke a Hostel Warden and then never appoint them again.
drop index if exists public.memberships_scoped_idx;
drop index if exists public.memberships_global_idx;
drop index if exists public.memberships_one_primary_idx;

create unique index memberships_scoped_idx
  on public.memberships(user_id, role, org_unit_id)
  where org_unit_id is not null and revoked_at is null;

create unique index memberships_global_idx
  on public.memberships(user_id, role)
  where org_unit_id is null and revoked_at is null;

create unique index memberships_one_primary_idx
  on public.memberships(user_id)
  where is_primary and revoked_at is null;

-- ---------------------------------------------------------------------------
-- 2. Teach the permission check about revocation
-- ---------------------------------------------------------------------------

-- expires_at was already honoured. It stays honoured, and stays opt-in: no row
-- has one, and nothing in this migration sets one.
create or replace function public.has_permission(p_permission text, p_target uuid default null)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.memberships m
    join public.role_permissions rp on rp.role = m.role
    where m.user_id = (select auth.uid())
      and rp.permission = p_permission
      and m.revoked_at is null
      and (m.expires_at is null or m.expires_at > now())
      and (
        m.org_unit_id is null
        or p_target is null
        or p_target in (select public.org_unit_descendants(m.org_unit_id))
      )
  );
$$;

-- A role change now retires the old primary membership rather than erasing it,
-- so "was faculty until March, institution_admin since" is answerable.
create or replace function public.set_primary_role(p_user_id uuid, p_legacy_role text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_scoped text;
  v_unit uuid;
begin
  if not public.has_role('admin') then
    raise exception 'FORBIDDEN: only an administrator may change a role';
  end if;

  -- Mirrors LEGACY_TO_SCOPED_ROLE in src/lib/roles.ts. Change one, change both.
  v_scoped := case p_legacy_role
    when 'superadmin'  then 'super_admin'
    when 'admin'       then 'institution_admin'
    when 'librarian'   then 'librarian'
    when 'club_leader' then 'club_leader'
    when 'faculty'     then 'faculty'
    else 'student'
  end;

  select org_unit_id into v_unit
  from public.memberships
  where user_id = p_user_id and is_primary and revoked_at is null;

  if v_unit is null then
    select coalesce(
      (select ou.id
         from public.org_units ou
         join public.profiles p on p.id = p_user_id
        where ou.kind = 'department' and ou.name = p.department),
      (select id from public.org_units
        where kind = 'institution' order by created_at, name limit 1)
    ) into v_unit;
  end if;

  update public.profiles set role = p_legacy_role where id = p_user_id;

  update public.memberships
  set revoked_at = now(),
      revoked_by = (select auth.uid()),
      revoke_reason = 'Main role changed to ' || p_legacy_role
  where user_id = p_user_id and is_primary and revoked_at is null;

  insert into public.memberships (user_id, role, org_unit_id, is_primary)
  values (
    p_user_id,
    v_scoped,
    case when v_scoped = 'super_admin' then null else v_unit end,
    true
  )
  on conflict do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. CRUD per module
-- ---------------------------------------------------------------------------

-- Generated from what each role already holds rather than typed out as ~200
-- literal rows. Two rules, and they are the ones a reader would apply by hand:
--
--   read   — a role that touches a module at all may read it.
--   write  — a role holding that module's `.manage` verb may also create,
--            update and delete in it.
--
-- The existing verbs are NOT replaced. `library.circulate`, `event.approve` and
-- `fee.collect` say things CRUD cannot, and issuing a book is not "creating a
-- loan row" — it is its own authority.

insert into public.role_permissions (role, permission)
select distinct rp.role, split_part(rp.permission, '.', 1) || '.read'
from public.role_permissions rp
on conflict do nothing;

insert into public.role_permissions (role, permission)
select distinct rp.role, split_part(rp.permission, '.', 1) || '.' || v.action
from public.role_permissions rp
cross join (values ('create'), ('update'), ('delete')) as v(action)
where rp.permission like '%.manage'
on conflict do nothing;

-- Super Admin holds every module outright, including ones no role touches yet.
insert into public.role_permissions (role, permission)
select 'super_admin', m.module || '.' || v.action
from (values
  ('platform'), ('org'), ('institution'), ('user'), ('club'), ('event'),
  ('announcement'), ('report'), ('audit'), ('library'), ('exam'), ('fee'),
  ('admission'), ('hostel'), ('transport'), ('placement'), ('student'),
  ('subscription'), ('admin')
) as m(module)
cross join (values ('read'), ('create'), ('update'), ('delete')) as v(action)
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 4. Checks — each must return zero rows
-- ---------------------------------------------------------------------------

-- (a) Every module a role touches is now readable by it.
--
-- select rp.role, split_part(rp.permission,'.',1) as module
-- from public.role_permissions rp
-- where not exists (
--   select 1 from public.role_permissions r2
--   where r2.role = rp.role
--     and r2.permission = split_part(rp.permission,'.',1) || '.read');

-- (b) Nothing was revoked by this migration.
--
-- select count(*) from public.memberships where revoked_at is not null;

-- (c) Still exactly one live primary per user, and nobody lost one.
--
-- select count(*) from public.profiles p where p.role is not null
--   and not exists (select 1 from public.memberships m
--     where m.user_id = p.id and m.is_primary and m.revoked_at is null);

-- (d) Nobody gained a role they did not already hold.
--
-- select role, count(*) from public.memberships where revoked_at is null
-- group by role order by role;
