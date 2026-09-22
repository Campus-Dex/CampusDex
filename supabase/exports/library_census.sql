-- Which library tables actually hold anything. READ-ONLY.
-- One statement, so the SQL editor returns the whole thing in one result.

select 'library_books'             as table_name, count(*) from public.library_books
union all select 'library_copies',            count(*) from public.library_copies
union all select 'library_categories',        count(*) from public.library_categories
union all select 'library_member_profiles',   count(*) from public.library_member_profiles
union all select 'library_circulation_rules', count(*) from public.library_circulation_rules
union all select 'library_closures',          count(*) from public.library_closures
union all select 'library_loans',             count(*) from public.library_loans
union all select 'library_fine_ledger',       count(*) from public.library_fine_ledger
union all select 'library_reservations',      count(*) from public.library_reservations
union all select 'library_notification_log',  count(*) from public.library_notification_log
union all select 'library_stock_takes',       count(*) from public.library_stock_takes
union all select 'library_stock_scans',       count(*) from public.library_stock_scans
union all select 'library_clearances',        count(*) from public.library_clearances
union all select 'library_settings',          count(*) from public.library_settings
union all select 'library_issues',            count(*) from public.library_issues
order by 2 desc, 1;
