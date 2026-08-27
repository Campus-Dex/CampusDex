-- "Sign-in activity" — lets a user see their own successful and failed
-- sign-in attempts.
--
-- SELECT on activity_logs was admin-only, which is right for the table as a
-- whole: it holds every feed view, search and read this person has ever made.
-- This policy opens ONLY their own `auth.%` rows — sign-ins, failures, OTP
-- checks, password changes — and nothing else. Postgres derives the identity
-- from the JWT, so the app never passes a user id and cannot widen this.
--
-- SELECT policies are OR'd, so the existing admin policy is unaffected.

DROP POLICY IF EXISTS "Users can view their own sign-in activity" ON public.activity_logs;

CREATE POLICY "Users can view their own sign-in activity"
  ON public.activity_logs
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND action LIKE 'auth.%'
  );
