-- Scoped RBAC: org units, memberships, permissions-as-data.
--
-- Why: roles were compiled-in strings. `src/lib/roles.ts` hardcoded predicates
-- (isAdmin / isLibrarian / isFaculty / isClubLeader) across 38 files, and
-- `public.has_role()` compared `profiles.role` to a literal for 58 RLS
-- policies. Neither carried any scope, so "HOD of DCS" or "coordinator of one
-- section" could not be said at all, and adding a persona (Hostel Warden, TPO)
-- meant a deploy.
--
-- After this: a persona is a row in app_roles, its capability is a row in
-- role_permissions, and its reach is an org_unit_id on a membership.
--
-- NON-DESTRUCTIVE. This migration creates new tables and re-defines two
-- functions. It does NOT drop a table, drop a column, delete a row, or alter
-- `profiles.role` — the legacy column stays the source of truth until the
-- parity check in step 9 passes.

-- ---------------------------------------------------------------------------
-- 1. The scope tree: institution ─ department ─ program ─ section
-- ---------------------------------------------------------------------------

create table if not exists public.org_units (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.org_units(id) on delete cascade,
  kind text not null check (kind in ('institution', 'department', 'program', 'section')),
  name text not null,
  code text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists org_units_parent_idx on public.org_units(parent_id);
create index if not exists org_units_kind_idx on public.org_units(kind);

-- Siblings must be uniquely named. Split in two because NULL parent_id (a root)
-- never equals itself in a plain unique constraint.
create unique index if not exists org_units_root_name_idx
  on public.org_units(name) where parent_id is null;
create unique index if not exists org_units_child_name_idx
  on public.org_units(parent_id, name) where parent_id is not null;

-- ---------------------------------------------------------------------------
-- 2. The persona catalog and its capabilities — data, not code
-- ---------------------------------------------------------------------------

create table if not exists public.app_roles (
  role text primary key,
  label text not null,
  description text,
  is_active boolean not null default true
);

-- Permission strings mirror PERMISSIONS in src/lib/rbac/permissions.ts. The
-- catalog stays in TypeScript for compile-time safety; the role -> permission
-- MAPPING lives here so a new persona needs no deploy.
create table if not exists public.role_permissions (
  role text not null references public.app_roles(role) on delete cascade,
  permission text not null,
  primary key (role, permission)
);

-- ---------------------------------------------------------------------------
-- 3. Membership: who, as what, where
-- ---------------------------------------------------------------------------

-- org_unit_id NULL means unscoped (platform / whole institution). Several rows
-- per user is the point: Faculty in DCS AND coordinator of one section AND TPO
-- institution-wide is three rows, not a new role called
-- "faculty_coordinator_tpo".
create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null references public.app_roles(role),
  org_unit_id uuid references public.org_units(id) on delete cascade,
  granted_by uuid references public.profiles(id) on delete set null,
  granted_at timestamptz not null default now(),
  expires_at timestamptz
);

create index if not exists memberships_user_idx on public.memberships(user_id);
create index if not exists memberships_org_unit_idx on public.memberships(org_unit_id);

create unique index if not exists memberships_scoped_idx
  on public.memberships(user_id, role, org_unit_id) where org_unit_id is not null;
create unique index if not exists memberships_global_idx
  on public.memberships(user_id, role) where org_unit_id is null;

-- ---------------------------------------------------------------------------
-- 4. Subtree resolution
-- ---------------------------------------------------------------------------

-- An HOD scoped to a department and a coordinator scoped to one section are the
-- same query at different depths. Recursive CTE rather than ltree or a
-- materialised path: no extension, and nothing to keep in sync on re-parent.
create or replace function public.org_unit_descendants(p_root uuid)
returns setof uuid
language sql
stable
set search_path = public, pg_temp
as $$
  with recursive tree as (
    select id from public.org_units where id = p_root
    union all
    select o.id from public.org_units o join tree t on o.parent_id = t.id
  )
  select id from tree;
$$;

-- ---------------------------------------------------------------------------
-- 5. The RLS primitive
-- ---------------------------------------------------------------------------

-- p_target NULL asks "may this caller do X at all?" — a scoped membership
-- satisfies it. Pass a target to ask "...to THIS unit", which is what any
-- policy touching departmental data should do.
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
      and (m.expires_at is null or m.expires_at > now())
      and (
        m.org_unit_id is null
        or p_target is null
        or p_target in (select public.org_unit_descendants(m.org_unit_id))
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- 6. Seed the 12 personas
-- ---------------------------------------------------------------------------

insert into public.app_roles (role, label, description) values
  ('super_admin',        'Super Admin',            'Platform level, cross-tenant.'),
  ('institution_admin',  'Institution Admin',      'Principal / Director.'),
  ('department_head',    'Department Head (HOD)',  'Scoped to a department subtree.'),
  ('faculty',            'Faculty',                'Scoped to assigned course-sections.'),
  ('class_coordinator',  'Class Coordinator',      'Scoped to a section; sees the whole student picture.'),
  ('exam_cell',          'Exam Cell / CoE',        'Controller of Examinations.'),
  ('accounts',           'Accounts / Fee Clerk',   'Fees and receipts.'),
  ('admission_officer',  'Admission Officer',      'Admissions intake.'),
  ('librarian',          'Librarian',              'Library desk.'),
  ('hostel_warden',      'Hostel Warden',          'Hostel blocks.'),
  ('transport_incharge', 'Transport In-charge',    'Routes and vehicles.'),
  ('tpo',                'TPO',                    'Training & Placement Officer.'),
  ('club_leader',        'Club Leader',            'Runs a student club.'),
  ('student',            'Student',                'Default member.')
on conflict (role) do nothing;

-- Super Admin holds everything that exists, now and later.
insert into public.role_permissions (role, permission)
select 'super_admin', p from (values
  ('platform.manage'), ('org.create'), ('org.delete'), ('org.suspend'), ('org.update'),
  ('org.view_analytics'), ('subscription.manage'), ('audit.view'),
  ('institution.create'), ('institution.delete'), ('institution.update'),
  ('institution.view_analytics'),
  ('user.invite'), ('user.approve'), ('user.manage'), ('user.assign_role'), ('admin.assign'),
  ('club.create'), ('club.delete'), ('club.update'), ('club.manage_members'),
  ('club.assign_leadership'), ('club.assign_mentor'), ('club.post'), ('club.view'),
  ('event.create'), ('event.update'), ('event.delete'), ('event.submit'), ('event.approve'),
  ('event.approve_flagship'), ('event.register'), ('event.checkin'),
  ('event.manage_volunteers'), ('event.issue_certificate'), ('event.upload_gallery'),
  ('event.submit_feedback'), ('event.view_reports'), ('event.view'),
  ('announcement.publish'), ('report.generate'), ('report.view'),
  ('library.manage'), ('library.circulate'), ('library.fine_manage'),
  ('exam.manage'), ('exam.publish_result'),
  ('fee.collect'), ('fee.manage'),
  ('admission.manage'),
  ('hostel.manage'), ('transport.manage'), ('placement.manage'),
  ('student.view_scoped')
) as t(p)
on conflict do nothing;

insert into public.role_permissions (role, permission) values
  ('institution_admin', 'institution.update'),
  ('institution_admin', 'institution.view_analytics'),
  ('institution_admin', 'user.invite'),
  ('institution_admin', 'user.approve'),
  ('institution_admin', 'user.manage'),
  ('institution_admin', 'user.assign_role'),
  ('institution_admin', 'club.create'),
  ('institution_admin', 'club.delete'),
  ('institution_admin', 'club.update'),
  ('institution_admin', 'club.manage_members'),
  ('institution_admin', 'club.assign_leadership'),
  ('institution_admin', 'club.assign_mentor'),
  ('institution_admin', 'club.post'),
  ('institution_admin', 'club.view'),
  ('institution_admin', 'event.create'),
  ('institution_admin', 'event.update'),
  ('institution_admin', 'event.delete'),
  ('institution_admin', 'event.submit'),
  ('institution_admin', 'event.approve'),
  ('institution_admin', 'event.approve_flagship'),
  ('institution_admin', 'event.checkin'),
  ('institution_admin', 'event.manage_volunteers'),
  ('institution_admin', 'event.issue_certificate'),
  ('institution_admin', 'event.upload_gallery'),
  ('institution_admin', 'event.view_reports'),
  ('institution_admin', 'event.view'),
  ('institution_admin', 'announcement.publish'),
  ('institution_admin', 'audit.view'),
  ('institution_admin', 'report.generate'),
  ('institution_admin', 'report.view'),
  ('institution_admin', 'student.view_scoped'),

  ('department_head', 'institution.view_analytics'),
  ('department_head', 'event.approve'),
  ('department_head', 'event.approve_flagship'),
  ('department_head', 'event.view_reports'),
  ('department_head', 'event.view'),
  ('department_head', 'club.view'),
  ('department_head', 'report.view'),
  ('department_head', 'student.view_scoped'),

  ('faculty', 'club.view'),
  ('faculty', 'event.view'),
  ('faculty', 'event.view_reports'),
  ('faculty', 'student.view_scoped'),

  ('class_coordinator', 'club.view'),
  ('class_coordinator', 'event.view'),
  ('class_coordinator', 'event.view_reports'),
  ('class_coordinator', 'report.view'),
  ('class_coordinator', 'student.view_scoped'),

  ('exam_cell', 'exam.manage'),
  ('exam_cell', 'exam.publish_result'),
  ('exam_cell', 'report.generate'),
  ('exam_cell', 'report.view'),
  ('exam_cell', 'student.view_scoped'),

  ('accounts', 'fee.collect'),
  ('accounts', 'fee.manage'),
  ('accounts', 'report.view'),
  ('accounts', 'student.view_scoped'),

  ('admission_officer', 'admission.manage'),
  ('admission_officer', 'user.invite'),
  ('admission_officer', 'report.view'),

  ('librarian', 'library.manage'),
  ('librarian', 'library.circulate'),
  ('librarian', 'library.fine_manage'),
  ('librarian', 'report.view'),
  ('librarian', 'student.view_scoped'),

  ('hostel_warden', 'hostel.manage'),
  ('hostel_warden', 'report.view'),
  ('hostel_warden', 'student.view_scoped'),

  ('transport_incharge', 'transport.manage'),
  ('transport_incharge', 'report.view'),

  ('tpo', 'placement.manage'),
  ('tpo', 'report.generate'),
  ('tpo', 'report.view'),
  ('tpo', 'student.view_scoped'),

  ('club_leader', 'club.view'),
  ('club_leader', 'club.post'),
  ('club_leader', 'club.manage_members'),
  ('club_leader', 'event.create'),
  ('club_leader', 'event.update'),
  ('club_leader', 'event.submit'),
  ('club_leader', 'event.manage_volunteers'),
  ('club_leader', 'event.upload_gallery'),
  ('club_leader', 'event.view_reports'),
  ('club_leader', 'event.view'),

  ('student', 'club.view'),
  ('student', 'event.view'),
  ('student', 'event.register'),
  ('student', 'event.submit_feedback')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 7. Seed the tree from data that already exists
-- ---------------------------------------------------------------------------

-- Institutions come from the multi-tenant schema, which is already populated:
-- GIET, Gateway College of Pharmacy, Gateway College of Architecture & Design.
insert into public.org_units (kind, name, code)
select 'institution', i.name, i.code
from app.institutions i
on conflict do nothing;

-- Fall back to one root if app.institutions was empty, so departments always
-- have a parent to hang from.
insert into public.org_units (kind, name)
select 'institution', 'Institution'
where not exists (select 1 from public.org_units where kind = 'institution')
on conflict do nothing;

-- Departments come from the free-text profiles.department. Only real values:
-- NULL, '', and the two rows holding an institution name ('GIET',
-- 'Gateway Education') are deliberately excluded — those are data to clean,
-- and must not silently become departments.
--
-- All departments hang from the oldest institution (GIET), because the free-text
-- column says which department someone is in but never which institution. That
-- is a starting shape, not a claim: re-parent Dept of Pharmacy under Gateway
-- College of Pharmacy with a single UPDATE when you want it right.
with root as (
  select id from public.org_units
  where kind = 'institution' order by created_at, name limit 1
)
insert into public.org_units (parent_id, kind, name)
select (select id from root), 'department', d.department
from (
  select distinct department
  from public.profiles
  where department is not null
    and btrim(department) <> ''
    and department not in ('GIET', 'Gateway Education')
) d
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 8. Backfill memberships from the roles running today
-- ---------------------------------------------------------------------------

-- Staff and platform roles are institution-wide. Faculty and students attach to
-- their department when it maps to a real unit, otherwise to the institution.
with root as (
  select id from public.org_units
  where kind = 'institution' order by created_at, name limit 1
)
insert into public.memberships (user_id, role, org_unit_id)
select
  p.id,
  case p.role
    when 'superadmin'  then 'super_admin'
    when 'admin'       then 'institution_admin'
    when 'librarian'   then 'librarian'
    when 'club_leader' then 'club_leader'
    when 'faculty'     then 'faculty'
    else 'student'
  end,
  case
    when p.role in ('superadmin') then null
    else coalesce(
      (select ou.id from public.org_units ou
        where ou.kind = 'department' and ou.name = p.department),
      (select id from root)
    )
  end
from public.profiles p
where p.role is not null
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 9. Keep all 58 existing policies working while the truth moves
-- ---------------------------------------------------------------------------

-- has_role() now answers from memberships OR the legacy profiles.role. Every
-- policy that calls it keeps working untouched, and nothing has to be rewritten
-- in one pass. The profiles.role half is dropped only once the parity check
-- passes and policies have migrated to has_permission().
--
-- Signature, volatility, security and search_path are preserved EXACTLY as the
-- original (volatile, NOT security definer, search_path=public, pg_temp).
-- Changing any of those would alter how the 58 policies evaluate.
create or replace function public.has_role(role_name text)
returns boolean
language sql
volatile
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and (role = role_name or (role_name = 'admin' and role = 'superadmin'))
  ) or exists (
    select 1 from public.memberships m
    where m.user_id = (select auth.uid())
      and (m.expires_at is null or m.expires_at > now())
      and (
        m.role = role_name
        or (role_name = 'admin' and m.role in ('institution_admin', 'super_admin'))
        or (role_name = 'superadmin' and m.role = 'super_admin')
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- 10. RLS
-- ---------------------------------------------------------------------------

alter table public.org_units enable row level security;
alter table public.app_roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.memberships enable row level security;

-- The catalog is not secret and the app reads it on every session hydrate.
drop policy if exists "Anyone can view org units" on public.org_units;
create policy "Anyone can view org units" on public.org_units for select using (true);

drop policy if exists "Anyone can view roles" on public.app_roles;
create policy "Anyone can view roles" on public.app_roles for select using (true);

drop policy if exists "Anyone can view role permissions" on public.role_permissions;
create policy "Anyone can view role permissions" on public.role_permissions for select using (true);

-- has_role() is NOT security definer, so it reads memberships as the caller.
-- Without this select policy every one of the 58 policies would start
-- returning false for the membership half.
drop policy if exists "Members can view own memberships" on public.memberships;
create policy "Members can view own memberships" on public.memberships
  for select using (user_id = (select auth.uid()) or public.has_role('admin'));

drop policy if exists "Admins manage org units" on public.org_units;
create policy "Admins manage org units" on public.org_units
  for all using (public.has_role('admin')) with check (public.has_role('admin'));

drop policy if exists "Admins manage memberships" on public.memberships;
create policy "Admins manage memberships" on public.memberships
  for all using (public.has_role('admin')) with check (public.has_role('admin'));

drop policy if exists "Admins manage role permissions" on public.role_permissions;
create policy "Admins manage role permissions" on public.role_permissions
  for all using (public.has_role('superadmin')) with check (public.has_role('superadmin'));

grant execute on function public.has_permission(text, uuid) to authenticated;
grant execute on function public.org_unit_descendants(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 11. Parity checks — run these right after applying, BEFORE relying on any of
--     it. Each must return zero rows. A row is a backfill bug, not a curiosity.
-- ---------------------------------------------------------------------------

-- (a) Every profile got exactly the membership its legacy role implies.
--     Mirrors LEGACY_TO_SCOPED_ROLE in src/lib/roles.ts — keep the two in step.
--
-- select p.id, p.role, m.role as membership_role
-- from public.profiles p
-- left join public.memberships m on m.user_id = p.id
-- where p.role is not null
--   and m.role is distinct from case p.role
--     when 'superadmin'  then 'super_admin'
--     when 'admin'       then 'institution_admin'
--     when 'librarian'   then 'librarian'
--     when 'club_leader' then 'club_leader'
--     when 'faculty'     then 'faculty'
--     else 'student' end;

-- (b) Nobody was left without a membership.
--
-- select count(*) from public.profiles p
-- where p.role is not null
--   and not exists (select 1 from public.memberships m where m.user_id = p.id);

-- (c) Every membership role actually grants something, and no permission was
--     seeded against a role that does not exist.
--
-- select role from public.memberships
-- except select role from public.role_permissions;

-- (d) The tree is acyclic and every non-root has a parent that exists.
--
-- select id, parent_id from public.org_units o
-- where parent_id is not null
--   and not exists (select 1 from public.org_units p where p.id = o.parent_id);

-- (e) Scope sanity: an HOD scoped to one department must not reach another.
--     Substitute two real department ids.
--
-- select (select count(*) from public.org_unit_descendants('<dcs-id>')) as dcs_subtree,
--        '<dms-section-id>' in (select public.org_unit_descendants('<dcs-id>')) as should_be_false;

-- (f) The library balance must not have moved.
--
-- select public.library_member_balance(m.id)
-- from public.library_member_profiles m
-- join public.profiles p on p.id = m.user_id
-- where p.roll_no = '23010001019';   -- expect 44400
