-- Close the SECURITY DEFINER RPC surface that anonymous callers can reach.
--
-- The Supabase security advisor flagged 9 SECURITY DEFINER functions as
-- executable by `anon`. Each was audited against its actual definition rather
-- than taken at face value:
--
--   set_primary_role, promote_batch
--     Already self-authorize -- both open with
--     `if not public.has_role('admin') then raise exception`.
--     Never an escalation path. Revoked from anon as defence in depth only.
--
--   sync_profile_email_confirmed
--     RETURNS trigger. Not meaningfully callable over PostgREST. Tidiness.
--
--   active_user_counts, active_users_detail
--     Return platform usage analytics. No anonymous use case.
--
--   get_push_subscriptions                                <-- the real hole
--     No authorization check of any kind, and when called with a NULL argument
--     it returns EVERY row of push_subscriptions: endpoint, auth and p256dh.
--     That is the full credential set needed to send arbitrary web pushes to
--     every user of the platform, callable by anyone with the project URL.
--
-- Note on grants: these functions carried `=X/postgres` in proacl, i.e. the
-- default EXECUTE grant to PUBLIC, on top of the explicit anon grant. Revoking
-- from `anon` alone would have changed nothing, because PUBLIC still covers
-- anonymous callers. Both are revoked below.
--
-- Deliberately NOT touched: has_faculty_grant(), is_library_staff() and
-- manages_club(). Those are referenced by 14 RLS policies across
-- club_applications, club_members, event_banners, events and library_*.
-- Revoking EXECUTE would make those policies error instead of tightening them,
-- and the functions leak nothing -- each answers a yes/no question about the
-- calling user.
--
-- service_role and authenticated grants are left intact: every one of these is
-- called from a Server Action through the cookie-based client.

revoke execute on function public.get_push_subscriptions(uuid[])      from public, anon;
revoke execute on function public.active_user_counts()                from public, anon;
revoke execute on function public.active_users_detail(integer)        from public, anon;
revoke execute on function public.promote_batch(text)                 from public, anon;
revoke execute on function public.set_primary_role(uuid, text)        from public, anon;
revoke execute on function public.sync_profile_email_confirmed()      from public, anon;
