-- Library data export — run BEFORE 204_remove_library.sql.
--
-- READ-ONLY. Every statement is a SELECT; there is no INSERT, UPDATE, DELETE,
-- DROP, ALTER, TRUNCATE or GRANT anywhere in this file. Running it cannot
-- change a single row.
--
-- HOW TO RUN: the Supabase SQL editor returns only the LAST statement's result
-- when you run a whole script, so pasting this file and hitting Run gives you
-- one table, not fifteen. Instead, for each line below: select just that line
-- and press Ctrl+Enter (Cmd+Enter on Mac). The editor runs the selection only.
-- Then use "Download CSV" on the result before moving to the next line.
--
-- Run library_census.sql first — most of these are probably empty, and an
-- empty table needs no CSV.
--
-- 204 is irreversible, so these files are the only copy afterwards.

select * from public.library_categories        order by id;
select * from public.library_books             order by id;
select * from public.library_copies            order by id;
select * from public.library_member_profiles   order by id;
select * from public.library_circulation_rules order by id;
select * from public.library_closures          order by id;
select * from public.library_loans             order by id;
select * from public.library_fine_ledger       order by id;
select * from public.library_reservations      order by id;
select * from public.library_notification_log  order by id;
select * from public.library_stock_takes       order by id;
select * from public.library_stock_scans       order by id;
select * from public.library_clearances        order by id;
select * from public.library_settings          order by id;

-- Legacy v1 table. 188 and 190 both claimed it would be dropped; neither did,
-- so it is still live and may still hold pre-catalogue issue history.
select * from public.library_issues            order by id;
