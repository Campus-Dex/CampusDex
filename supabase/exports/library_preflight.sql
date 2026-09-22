-- What 204 will touch. READ-ONLY — run this before the migration.
-- Nothing here modifies anything; it only reports.

-- 1. Anything OUTSIDE the library that depends on a library table or function.
--    This must return ZERO rows. Any row here is something 204 would have to
--    destroy to proceed, and 204 is written to abort rather than do that.
select
  dependent_ns.nspname || '.' || dependent.relname as dependent_object,
  dependent.relkind                                as kind,
  'depends on'                                     as rel,
  referenced_ns.nspname || '.' || referenced.relname as library_object
from pg_depend d
join pg_rewrite r          on r.oid = d.objid
join pg_class dependent    on dependent.oid = r.ev_class
join pg_namespace dependent_ns on dependent_ns.oid = dependent.relnamespace
join pg_class referenced   on referenced.oid = d.refobjid
join pg_namespace referenced_ns on referenced_ns.oid = referenced.relnamespace
where referenced.relname like 'library%'
  and dependent.relname not like 'library%'
  and dependent_ns.nspname not in ('pg_catalog', 'information_schema');

-- 2. Foreign keys pointing INTO the library from outside. Must be ZERO rows.
select
  con.conname,
  src_ns.nspname || '.' || src.relname as from_table,
  tgt_ns.nspname || '.' || tgt.relname as to_library_table
from pg_constraint con
join pg_class src on src.oid = con.conrelid
join pg_namespace src_ns on src_ns.oid = src.relnamespace
join pg_class tgt on tgt.oid = con.confrelid
join pg_namespace tgt_ns on tgt_ns.oid = tgt.relnamespace
where con.contype = 'f'
  and tgt.relname like 'library%'
  and src.relname not like 'library%';

-- 3. Exactly what 204 changes outside the library tables. Every number here is
--    the blast radius, and nothing else is touched.
select 'profiles to be RE-ROLED (not deleted)' as what,
       count(*) from public.profiles where role = 'librarian'
union all
select 'membership rows to be deleted (librarian only)',
       count(*) from public.memberships where role = 'librarian'
union all
select 'role_permissions rows to be deleted',
       count(*) from public.role_permissions
       where permission like 'library.%' or role = 'librarian'
union all
select 'app_roles rows to be deleted',
       count(*) from public.app_roles where role = 'librarian'
union all
select 'notifications to be deleted (type=library only)',
       count(*) from public.notifications where type = 'library'
union all
select '--- UNTOUCHED: total auth users ---',
       count(*) from auth.users
union all
select '--- UNTOUCHED: total profiles ---',
       count(*) from public.profiles
union all
select '--- UNTOUCHED: non-library notifications ---',
       count(*) from public.notifications where type is distinct from 'library';
