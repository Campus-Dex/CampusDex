-- Allow administrators to manually trigger settle_event_rewards() from the dashboard.
CREATE OR REPLACE FUNCTION public.admin_settle_event_rewards()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.has_role('admin') THEN
    RAISE EXCEPTION 'Forbidden: only administrators can settle event rewards';
  END IF;

  RETURN public.settle_event_rewards();
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_settle_event_rewards() TO authenticated;
