-- Migration: Add UPDATE policy for club_members
-- Leaders, presidents, vice presidents, and admins can update member roles.
-- Without this policy, role promotions via promoteClubMember() were silently
-- blocked by RLS (no rows affected).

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
        AND cm.role IN ('leader', 'president')
    )
);
