-- ============================================================================
-- CampusDex — Legacy → Multi-Tenant Backfill (102)
-- ----------------------------------------------------------------------------
-- Copies the legacy single-tenant graph in `public` (profiles / clubs /
-- club_members / events / event_registrations) into the new `app` schema,
-- scoped into ONE target organization + institution.
--
-- Idempotent (ON CONFLICT DO NOTHING) → safe to dry-run and re-run. Legacy
-- tables are left intact; retire them in a later migration after cutover.
--
-- Usage (after bootstrapping — see 103):
--   SELECT * FROM app.backfill_tenant('<org_id>'::uuid, '<institution_id>'::uuid);
-- ============================================================================

CREATE OR REPLACE FUNCTION app.backfill_tenant(p_org uuid, p_institution uuid)
RETURNS TABLE (users_migrated int, clubs_migrated int, events_migrated int)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = app, public AS $$
DECLARE v_users int; v_clubs int; v_events int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM app.organizations WHERE id = p_org) THEN
    RAISE EXCEPTION 'Target organization % does not exist', p_org;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM app.institutions WHERE id = p_institution AND organization_id = p_org) THEN
    RAISE EXCEPTION 'Institution % is not in organization %', p_institution, p_org;
  END IF;
  IF to_regclass('public.profiles') IS NULL THEN
    RAISE NOTICE 'No legacy public.profiles table — nothing to backfill.';
    users_migrated := 0; clubs_migrated := 0; events_migrated := 0; RETURN NEXT; RETURN;
  END IF;

  -- USERS (legacy role → system role; superadmin handled by bootstrap)
  INSERT INTO app.users
    (id, organization_id, institution_id, role, full_name, email, avatar_url, status, approved_at)
  SELECT
    p.id, p_org, p_institution,
    CASE p.role
      WHEN 'admin'   THEN 'institution_admin'::app.system_role
      WHEN 'faculty' THEN 'faculty'::app.system_role
      ELSE 'student'::app.system_role
    END,
    COALESCE(p.full_name, split_part(COALESCE(p.email, 'user'), '@', 1)),
    COALESCE(p.email, p.id::text || '@migrated.local'),
    p.avatar_url, 'active', now()
  FROM public.profiles p
  WHERE p.role IS DISTINCT FROM 'superadmin'
  ON CONFLICT (id) DO NOTHING;
  GET DIAGNOSTICS v_users = ROW_COUNT;

  INSERT INTO app.student_profiles (user_id, institution_id, student_id, branch, year)
  SELECT u.id, p_institution, p.roll_no, p.department, p.year
  FROM app.users u JOIN public.profiles p ON p.id = u.id
  WHERE u.role = 'student' AND u.institution_id = p_institution
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO app.faculty_profiles (user_id, institution_id, designation, department)
  SELECT u.id, p_institution,
         CASE lower(COALESCE(p.designation, ''))
           WHEN 'director'  THEN 'director'::app.faculty_designation
           WHEN 'principal' THEN 'principal'::app.faculty_designation
           WHEN 'mentor'    THEN 'club_mentor'::app.faculty_designation
           ELSE 'faculty_coordinator'::app.faculty_designation
         END, p.department
  FROM app.users u JOIN public.profiles p ON p.id = u.id
  WHERE u.role = 'faculty' AND u.institution_id = p_institution
  ON CONFLICT (user_id) DO NOTHING;

  -- CLUBS
  INSERT INTO app.clubs
    (id, organization_id, institution_id, name, slug, description, logo_url, banner_url, category, status, created_by)
  SELECT c.id, p_org, p_institution, c.name,
         lower(regexp_replace(c.name, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(c.id::text, 1, 6),
         c.description, c.logo_url, c.banner_url, c.category, 'active', c.leader_id
  FROM public.clubs c
  ON CONFLICT (id) DO NOTHING;
  GET DIAGNOSTICS v_clubs = ROW_COUNT;

  INSERT INTO app.club_members (club_id, institution_id, student_id, role)
  SELECT cm.club_id, p_institution, cm.user_id,
    CASE cm.role
      WHEN 'leader'    THEN 'president'::app.club_role
      WHEN 'moderator' THEN 'head'::app.club_role
      ELSE 'member'::app.club_role
    END
  FROM public.club_members cm
  JOIN app.users u ON u.id = cm.user_id
  JOIN app.clubs cc ON cc.id = cm.club_id
  ON CONFLICT (club_id, student_id) DO NOTHING;

  INSERT INTO app.club_members (club_id, institution_id, student_id, role)
  SELECT c.id, p_institution, c.leader_id, 'president'::app.club_role
  FROM public.clubs c JOIN app.users u ON u.id = c.leader_id
  WHERE c.leader_id IS NOT NULL
  ON CONFLICT (club_id, student_id) DO NOTHING;

  -- EVENTS
  INSERT INTO app.events
    (id, organization_id, institution_id, club_id, title, description, banner_url,
     venue, start_date, end_date, status, created_by, approved_at)
  SELECT e.id, p_org, p_institution, e.club_id, e.title, e.description, e.banner_url,
         e.location, e.start_date, COALESCE(e.end_date, e.start_date),
         CASE e.status
           WHEN 'ongoing'   THEN 'ongoing'::app.event_status
           WHEN 'completed' THEN 'completed'::app.event_status
           WHEN 'cancelled' THEN 'cancelled'::app.event_status
           ELSE 'approved'::app.event_status
         END,
         e.organizer_id, now()
  FROM public.events e
  ON CONFLICT (id) DO NOTHING;
  GET DIAGNOSTICS v_events = ROW_COUNT;

  INSERT INTO app.event_registrations (event_id, institution_id, student_id)
  SELECT r.event_id, p_institution, r.user_id
  FROM public.event_registrations r
  JOIN app.users u ON u.id = r.user_id
  JOIN app.events ev ON ev.id = r.event_id
  ON CONFLICT (event_id, student_id) DO NOTHING;

  users_migrated := v_users; clubs_migrated := v_clubs; events_migrated := v_events;
  RETURN NEXT;
END;
$$;
