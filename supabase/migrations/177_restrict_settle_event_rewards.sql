-- 176 revoked settle_event_rewards() from PUBLIC, which is not enough: Supabase
-- grants EXECUTE to anon and authenticated explicitly, so the function stayed
-- callable over PostgREST by anyone with the anon key.
--
-- Only the worker cron (service_role) should ever trigger a payout.

revoke execute on function public.settle_event_rewards() from anon, authenticated;
