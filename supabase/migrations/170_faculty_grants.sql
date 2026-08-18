-- Per-faculty grants for event + banner creation.
--
-- Faculty could never actually create an event: the legacy INSERT policy on
-- `events` requires has_role('admin') OR has_role('club_leader'), and
-- `event_banners` is admin/superadmin only. Rather than opening either up to
-- every faculty account, an admin ticks the grant per user and RLS honours it.
--
-- Banners get a `created_by` owner column so a granted faculty member can edit
-- and delete their OWN banners without touching anyone else's.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS can_create_events boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_create_banners boolean NOT NULL DEFAULT false;

ALTER TABLE public.event_banners
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Does the caller hold a faculty grant? SECURITY DEFINER + stable so the policy
-- can read `profiles` without recursing through its own RLS.
CREATE OR REPLACE FUNCTION public.has_faculty_grant(grant_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'faculty'
      AND CASE grant_name
            WHEN 'events'  THEN can_create_events
            WHEN 'banners' THEN can_create_banners
            ELSE false
          END
  );
$$;

REVOKE ALL ON FUNCTION public.has_faculty_grant(text) FROM public;
GRANT EXECUTE ON FUNCTION public.has_faculty_grant(text) TO authenticated;

-- ── events ────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Leaders and admins can create events" ON public.events;
CREATE POLICY "Leaders and admins can create events" ON public.events
  FOR INSERT WITH CHECK (
    (SELECT auth.uid()) = organizer_id
    AND (
      public.has_role('admin')
      OR public.has_role('club_leader')
      OR public.has_faculty_grant('events')
    )
  );

-- ── event_banners ─────────────────────────────────────────────────────────
-- Admins keep full access (existing policy). Granted faculty may add banners
-- and manage only the ones they created.
DROP POLICY IF EXISTS "Granted faculty can create banners" ON public.event_banners;
CREATE POLICY "Granted faculty can create banners" ON public.event_banners
  FOR INSERT WITH CHECK (
    public.has_faculty_grant('banners') AND created_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Granted faculty can update own banners" ON public.event_banners;
CREATE POLICY "Granted faculty can update own banners" ON public.event_banners
  FOR UPDATE USING (
    public.has_faculty_grant('banners') AND created_by = (SELECT auth.uid())
  ) WITH CHECK (
    public.has_faculty_grant('banners') AND created_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Granted faculty can delete own banners" ON public.event_banners;
CREATE POLICY "Granted faculty can delete own banners" ON public.event_banners
  FOR DELETE USING (
    public.has_faculty_grant('banners') AND created_by = (SELECT auth.uid())
  );
