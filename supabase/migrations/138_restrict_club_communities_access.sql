-- Migration 138: Restrict Club Communities Access
-- Ensure club-generated communities are only discoverable, viewable, and joinable by students who have joined the corresponding club.

-- 1. Update communities SELECT policy
DROP POLICY IF EXISTS "Anyone can view public communities" ON public.communities;
CREATE POLICY "Anyone can view public communities"
    ON public.communities FOR SELECT USING (
        (is_private = false AND (
            community_type IS DISTINCT FROM 'club'
            OR EXISTS (
                SELECT 1 FROM public.club_members 
                WHERE club_id = linked_entity_id AND user_id = auth.uid()
            )
        ))
        OR public.is_community_member(id, auth.uid()) 
        OR public.has_role('admin')
        OR public.has_role('superadmin')
    );

-- 2. Update community_members INSERT policy
DROP POLICY IF EXISTS "Users can join public communities" ON public.community_members;
CREATE POLICY "Users can join public communities"
    ON public.community_members FOR INSERT WITH CHECK (
        user_id = auth.uid() AND (
            EXISTS (
                SELECT 1 FROM public.communities 
                WHERE id = community_id 
                AND is_private = false 
                AND (
                    community_type IS DISTINCT FROM 'club' 
                    OR EXISTS (
                        SELECT 1 FROM public.club_members 
                        WHERE club_id = linked_entity_id AND user_id = auth.uid()
                    )
                )
            )
        )
    );
