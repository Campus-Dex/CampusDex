-- Does the live schema match what 204 assumes? READ-ONLY.
-- One statement, so the SQL editor returns all of it in one result.

select 'memberships.is_primary column exists' as check_name,
       (select case when count(*) > 0 then 'YES' else 'NO -- 196 not applied' end
        from information_schema.columns
        where table_schema = 'public' and table_name = 'memberships'
          and column_name = 'is_primary') as result
union all
select 'memberships.revoked_at column exists',
       (select case when count(*) > 0 then 'YES' else 'NO -- 197 not applied' end
        from information_schema.columns
        where table_schema = 'public' and table_name = 'memberships'
          and column_name = 'revoked_at')
union all
select 'app_roles total rows (any role)',
       (select count(*)::text from public.app_roles)
union all
select 'role_permissions total rows (any permission)',
       (select count(*)::text from public.role_permissions)
union all
select 'memberships total rows (any role)',
       (select count(*)::text from public.memberships)
union all
select 'profiles_role_check still allows librarian',
       coalesce((select case when pg_get_constraintdef(oid) like '%librarian%'
                             then 'YES -- 204 narrows it' else 'no -- already absent' end
                 from pg_constraint where conname like '%profiles_role_check%' limit 1),
                'constraint not found')
union all
select 'notifications_type_check still allows library',
       coalesce((select case when pg_get_constraintdef(oid) like '%''library''%'
                             then 'YES -- 204 narrows it' else 'no -- already absent' end
                 from pg_constraint where conname like '%notifications_type_check%' limit 1),
                'constraint not found')
union all
select 'is_library_staff() function present',
       (select case when count(*) > 0 then 'YES' else 'no' end
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'is_library_staff')
union all
select 'library_* TABLES present',
       (select count(*)::text from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname like 'library%' and c.relkind = 'r')
union all
select 'library_* FUNCTIONS present',
       (select count(*)::text from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname like 'library%')
union all
select 'library_* SEQUENCES present',
       (select count(*)::text from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname like 'library%' and c.relkind = 'S');
