-- "See where you've logged in" + per-device sign-out.
--
-- auth.sessions is the only real answer here: activity_logs records where a
-- login HAPPENED, but you cannot sign out a log entry. Deleting a session row
-- cascades to auth.refresh_tokens, which is what actually revokes access.
--
-- PostgREST does not expose the auth schema, so both operations go through
-- SECURITY DEFINER functions. Every one filters on auth.uid() internally, so a
-- caller who passes somebody else's session id simply affects zero rows —
-- the id is never trusted on its own.

CREATE OR REPLACE FUNCTION public.my_sessions()
 RETURNS TABLE (
   id uuid,
   created_at timestamptz,
   last_seen_at timestamptz,
   user_agent text,
   ip text,
   is_current boolean
 )
 LANGUAGE sql
 SECURITY DEFINER
 STABLE
 SET search_path TO ''
AS $function$
  SELECT
    s.id,
    s.created_at,
    COALESCE(s.refreshed_at AT TIME ZONE 'UTC', s.created_at) AS last_seen_at,
    s.user_agent,
    host(s.ip) AS ip,
    s.id IS NOT DISTINCT FROM NULLIF(auth.jwt() ->> 'session_id', '')::uuid AS is_current
  FROM auth.sessions s
  WHERE s.user_id = auth.uid()
  ORDER BY COALESCE(s.refreshed_at AT TIME ZONE 'UTC', s.created_at) DESC;
$function$;

-- Returns true when a session was actually revoked. A session id belonging to
-- another user matches nothing and returns false — it is not an error path the
-- caller can use to probe for valid ids.
CREATE OR REPLACE FUNCTION public.revoke_my_session(target_session_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  removed integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  DELETE FROM auth.sessions
   WHERE id = target_session_id
     AND user_id = auth.uid();

  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed > 0;
END;
$function$;

-- Signs out every other device, keeping the caller's current session.
CREATE OR REPLACE FUNCTION public.revoke_my_other_sessions()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  removed integer;
  current_session uuid := NULLIF(auth.jwt() ->> 'session_id', '')::uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  DELETE FROM auth.sessions
   WHERE user_id = auth.uid()
     AND id IS DISTINCT FROM current_session;

  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END;
$function$;

REVOKE ALL ON FUNCTION public.my_sessions() FROM public, anon;
REVOKE ALL ON FUNCTION public.revoke_my_session(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.revoke_my_other_sessions() FROM public, anon;

GRANT EXECUTE ON FUNCTION public.my_sessions() TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_my_session(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_my_other_sessions() TO authenticated;
