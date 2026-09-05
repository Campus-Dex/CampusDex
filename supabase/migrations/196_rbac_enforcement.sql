-- Make the RBAC actually enforce something.
--
-- 195 installed the model; nothing used it. This migration does three things:
--   1. stops profiles.role and memberships from drifting apart,
--   2. moves the library's 8 RLS policies onto has_permission(),
--   3. bridges public.classes into the tree as sections.
--
-- NON-DESTRUCTIVE to existing data: no table or column is dropped, no profile
-- row is deleted. It adds one column, redefines one function, adds one, and
-- inserts rows. The only deletes it can perform are of membership rows it also
-- rewrites, inside set_primary_role().

-- ---------------------------------------------------------------------------
-- 1. Mark which membership mirrors profiles.role
-- ---------------------------------------------------------------------------

-- A user has exactly one PRIMARY membership — the one that mirrors the legacy
-- profiles.role — plus any number of extra personas (HOD of DCS, TPO, warden).
-- Without this flag, a role change would have to guess which membership to
-- rewrite and would happily delete someone's HOD grant on the way past.
alter table public.memberships
  add column if not exists is_primary boolean not null default false;

-- Everything 195 backfilled came from profiles.role, so it is all primary.
update public.memberships m
set is_primary = true
where not m.is_primary
  and exists (select 1 from public.profiles p where p.id = m.user_id)
  and m.role in ('super_admin', 'institution_admin', 'librarian',
                 'club_leader', 'faculty', 'student');

create unique index if not exists memberships_one_primary_idx
  on public.memberships(user_id) where is_primary;

-- ---------------------------------------------------------------------------
-- 2. One place that changes a person's primary role
-- ---------------------------------------------------------------------------

-- Writes profiles.role AND the primary membership, or neither. Two client-side
-- statements could half-fail and leave the two disagreeing, which is exactly
-- the drift this migration exists to stop.
--
-- Extra personas are untouched: only the row flagged is_primary is rewritten.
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
  -- SECURITY DEFINER bypasses RLS, so the guard has to be explicit.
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

  -- Keep the scope they already had; a role change is not a transfer between
  -- departments. Fall back to their department, then to the institution.
  select org_unit_id into v_unit
  from public.memberships
  where user_id = p_user_id and is_primary;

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

  delete from public.memberships where user_id = p_user_id and is_primary;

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

grant execute on function public.set_primary_role(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Library parity — MUST run before the function swap below
-- ---------------------------------------------------------------------------

-- is_library_staff() allows admin, superadmin and librarian today. super_admin
-- holds every permission, but institution_admin was seeded with no library.*
-- at all — swapping the function without these three rows locks the admin out
-- of the library entirely.
--
-- Three rows, no deploy. That is the model working as intended.
insert into public.role_permissions (role, permission) values
  ('institution_admin', 'library.manage'),
  ('institution_admin', 'library.circulate'),
  ('institution_admin', 'library.fine_manage')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 4. Move the library's 8 RLS policies onto the permission model
-- ---------------------------------------------------------------------------

-- Not one policy is edited. All 8 call this function, so its body is the only
-- thing that has to change — the same lever 195 pulled on has_role().
--
-- Signature, volatility, security and search_path are preserved exactly as the
-- original (stable, security definer, search_path=public).
create or replace function public.is_library_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_permission('library.manage');
$$;

-- ---------------------------------------------------------------------------
-- 5. Section bridge — public.classes is already a section roster
-- ---------------------------------------------------------------------------

-- A class ("BTech CSE 7th Sem", 38 students, all DCS) is a section in
-- everything but name. Reuse it rather than inventing a parallel model.
--
-- Only classes whose students all share ONE department are mapped: a class
-- spanning two departments has no single correct parent, and that is data to
-- clean rather than a parent to guess.
with class_dept as (
  select c.id as class_id, c.name as class_name,
         min(p.department) as dept
  from public.classes c
  join public.profiles p on p.class_id = c.id
  where p.department is not null and btrim(p.department) <> ''
  group by c.id, c.name
  having count(distinct p.department) = 1
)
insert into public.org_units (parent_id, kind, name)
select d.id, 'section', cd.class_name
from class_dept cd
join public.org_units d on d.kind = 'department' and d.name = cd.dept
on conflict do nothing;

-- Move those students from the department down to their section. Joined
-- through class -> department -> section rather than by section name alone:
-- two departments may each hold a "Section A", and the unique index only
-- guarantees names are unique among siblings.
with class_dept as (
  select c.id as class_id, c.name as class_name,
         min(p.department) as dept
  from public.classes c
  join public.profiles p on p.class_id = c.id
  where p.department is not null and btrim(p.department) <> ''
  group by c.id, c.name
  having count(distinct p.department) = 1
),
section_of_class as (
  select cd.class_id, s.id as section_id
  from class_dept cd
  join public.org_units d on d.kind = 'department' and d.name = cd.dept
  join public.org_units s on s.parent_id = d.id
                         and s.kind = 'section'
                         and s.name = cd.class_name
)
update public.memberships m
set org_unit_id = soc.section_id
from public.profiles p
join section_of_class soc on soc.class_id = p.class_id
where m.user_id = p.id
  and m.is_primary
  and m.role = 'student';

-- ---------------------------------------------------------------------------
-- 6. Checks — each must return zero rows
-- ---------------------------------------------------------------------------

-- (a) profiles.role and the primary membership agree, for everyone.
--
-- select p.id, p.role, m.role from public.profiles p
-- left join public.memberships m on m.user_id = p.id and m.is_primary
-- where p.role is not null and m.role is distinct from (case p.role
--   when 'superadmin' then 'super_admin' when 'admin' then 'institution_admin'
--   when 'librarian' then 'librarian' when 'club_leader' then 'club_leader'
--   when 'faculty' then 'faculty' else 'student' end);

-- (b) Nobody has two primary memberships.
--
-- select user_id from public.memberships where is_primary
-- group by user_id having count(*) > 1;

-- (c) The admin can still reach the library (expect exactly one row, > 0).
--
-- select count(*) from public.role_permissions
-- where role = 'institution_admin' and permission like 'library.%';

-- (d) Every section hangs off a department.
--
-- select s.name from public.org_units s
-- join public.org_units d on d.id = s.parent_id
-- where s.kind = 'section' and d.kind <> 'department';
