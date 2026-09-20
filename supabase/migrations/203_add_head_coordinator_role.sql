-- ============================================================================
-- Migration 203: Add 'head_coordinator' role for cells
-- ----------------------------------------------------------------------------
-- Allows 'head_coordinator' as a club role. Head Coordinators act as presidents
-- within cells (full management rights: approve applications, post announcements,
-- manage positions, update cell settings, promote/remove members).
-- Multiple members can hold this role simultaneously.
-- ============================================================================

-- 1. Add 'head_coordinator' to app.club_role enum (if app schema is present)
DO $$ BEGIN
  ALTER TYPE app.club_role ADD VALUE IF NOT EXISTS 'head_coordinator';
EXCEPTION WHEN undefined_object THEN NULL;
END $$;

-- 2. Update check constraint on public.club_members
DO $$
DECLARE
    con_name text;
BEGIN
    SELECT constraint_name INTO con_name
    FROM information_schema.check_constraints
    WHERE constraint_name LIKE '%club_members_role_check%';

    IF con_name IS NOT NULL THEN
        EXECUTE 'ALTER TABLE public.club_members DROP CONSTRAINT ' || con_name;
    END IF;
END $$;

ALTER TABLE public.club_members
ADD CONSTRAINT club_members_role_check
CHECK (role IN (
  'member', 'moderator', 'leader', 'president', 'vice_president',
  'secretary', 'treasurer', 'core_team', 'head', 'coordinator',
  'volunteer', 'head_coordinator'
));

-- 3. Update public.manages_club to include 'head_coordinator'
CREATE OR REPLACE FUNCTION public.manages_club(target_club uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT public.has_role('admin')
      OR EXISTS (
        SELECT 1 FROM public.clubs c
        WHERE c.id = target_club AND c.leader_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.club_members cm
        WHERE cm.club_id = target_club
          AND cm.user_id = auth.uid()
          AND cm.role IN ('leader', 'president', 'vice_president', 'head', 'head_coordinator')
      );
$$;

-- 4. Update app.can_manage_club to include 'head_coordinator'
DO $$ BEGIN
  CREATE OR REPLACE FUNCTION app.can_manage_club(target_club uuid)
  RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $f$
    SELECT EXISTS (
      SELECT 1 FROM app.clubs c
      WHERE c.id = target_club AND (
        app.can_admin_institution(c.institution_id)
        OR c.mentor_id = auth.uid()
        OR app.has_club_role(target_club, ARRAY['president','vice_president','head','head_coordinator']::app.club_role[])
      )
    );
  $f$;
EXCEPTION WHEN undefined_table OR undefined_function THEN NULL;
END $$;

-- 5. Update UPDATE policy on public.club_members
DROP POLICY IF EXISTS "Leaders and Admins can update members" ON public.club_members;
CREATE POLICY "Leaders and Admins can update members"
ON public.club_members FOR UPDATE TO authenticated
USING (
    public.has_role('admin')
    OR
    EXISTS (
        SELECT 1 FROM public.clubs c
        WHERE c.id = club_id
        AND c.leader_id = auth.uid()
    )
    OR
    EXISTS (
        SELECT 1 FROM public.club_members cm
        WHERE cm.club_id = club_id
        AND cm.user_id = auth.uid()
        AND cm.role IN ('leader', 'president', 'head_coordinator')
    )
);

-- 6. Ensure managers can remove members on public.club_members
DROP POLICY IF EXISTS "Club managers can remove members" ON public.club_members;
CREATE POLICY "Club managers can remove members"
  ON public.club_members
  FOR DELETE
  TO authenticated
  USING (public.manages_club(club_id));

-- 7. Update public.club_positions policy to include head_coordinator
DROP POLICY IF EXISTS "Club leaders and admins can manage positions" ON public.club_positions;
CREATE POLICY "Club leaders and admins can manage positions"
    ON public.club_positions FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.club_members
            WHERE club_id = public.club_positions.club_id
            AND user_id = auth.uid()
            AND role IN ('leader', 'president', 'vice_president', 'secretary', 'head_coordinator')
        )
        OR 
        EXISTS (
            SELECT 1 FROM public.clubs
            WHERE id = public.club_positions.club_id
            AND leader_id = auth.uid()
        )
        OR
        EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid()
            AND role = 'admin'
        )
    );

-- 8. Update public.club_announcements policy to include head_coordinator
DROP POLICY IF EXISTS "Club leaders and admins can insert announcements" ON public.club_announcements;
CREATE POLICY "Club leaders and admins can insert announcements"
    ON public.club_announcements FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.club_members
            WHERE club_id = public.club_announcements.club_id
            AND user_id = auth.uid()
            AND role IN ('leader', 'president', 'vice_president', 'secretary', 'head_coordinator')
        )
        OR 
        EXISTS (
            SELECT 1 FROM public.clubs
            WHERE id = public.club_announcements.club_id
            AND leader_id = auth.uid()
        )
        OR
        EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid()
            AND role = 'admin'
        )
    );
