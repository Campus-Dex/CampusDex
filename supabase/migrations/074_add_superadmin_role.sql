-- ============================================================================
-- CampusDex — Allow the `superadmin` profile role (074)
-- ----------------------------------------------------------------------------
-- The superadmin role was introduced in the app (UI + server checks) but the
-- profiles.role CHECK constraint (migration 006) never permitted it, so
-- assigning it via SQL/updateUserRole() fails a constraint violation. This
-- migration widens the constraint to include 'superadmin'.
--
-- Follows the drop-then-recreate pattern used in 006 so it is idempotent and
-- tolerant of the constraint's auto-generated name.
-- ============================================================================

DO $$
DECLARE con_name text;
BEGIN
  SELECT constraint_name INTO con_name
  FROM information_schema.table_constraints
  WHERE table_schema = 'public'
    AND table_name = 'profiles'
    AND constraint_name LIKE '%profiles_role_check%'
  LIMIT 1;

  IF con_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.profiles DROP CONSTRAINT ' || quote_ident(con_name);
  END IF;
END $$;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('user', 'student', 'alumni', 'faculty', 'club_leader', 'admin', 'superadmin'));
