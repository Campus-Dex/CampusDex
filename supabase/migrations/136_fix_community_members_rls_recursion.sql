-- Migration 136: Fix RLS Policy Recursion on community_members
-- Drop old policies and replace with non-recursive SECURITY DEFINER helper functions.

-- 1. Create helper functions running as SECURITY DEFINER to bypass RLS and prevent infinite recursion
CREATE OR REPLACE FUNCTION public.is_community_member(p_community_id UUID, p_user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.community_members 
        WHERE community_id = p_community_id AND user_id = p_user_id
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_community_admin(p_community_id UUID, p_user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.community_members 
        WHERE community_id = p_community_id AND user_id = p_user_id AND role IN ('owner', 'admin')
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_channel_member(p_channel_id UUID, p_user_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
    v_community_id UUID;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Wait, let's make sure the is_channel_member function matches the full implementation:
CREATE OR REPLACE FUNCTION public.is_channel_member(p_channel_id UUID, p_user_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
    v_community_id UUID;
BEGIN
    SELECT community_id INTO v_community_id 
    FROM public.community_channels 
    WHERE id = p_channel_id;
    
    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;
    
    RETURN public.is_community_member(v_community_id, p_user_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_channel_moderator(p_channel_id UUID, p_user_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
    v_community_id UUID;
BEGIN
    SELECT community_id INTO v_community_id 
    FROM public.community_channels 
    WHERE id = p_channel_id;
    
    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;
    
    RETURN EXISTS (
        SELECT 1 FROM public.community_members 
        WHERE community_id = v_community_id AND user_id = p_user_id AND role IN ('owner', 'admin', 'moderator')
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Re-create communities policies
DROP POLICY IF EXISTS "Anyone can view public communities" ON public.communities;
CREATE POLICY "Anyone can view public communities"
    ON public.communities FOR SELECT USING (
        is_private = false 
        OR public.is_community_member(id, auth.uid()) 
        OR public.has_role('admin')
    );

DROP POLICY IF EXISTS "Owners and Admins can update communities" ON public.communities;
CREATE POLICY "Owners and Admins can update communities"
    ON public.communities FOR UPDATE USING (
        public.is_community_admin(id, auth.uid()) 
        OR public.has_role('admin')
    );

-- 3. Re-create community_members policies
DROP POLICY IF EXISTS "Members can view other members" ON public.community_members;
CREATE POLICY "Members can view other members"
    ON public.community_members FOR SELECT USING (
        public.is_community_member(community_id, auth.uid()) 
        OR public.has_role('admin') 
        OR EXISTS (
            SELECT 1 FROM public.communities c WHERE c.id = community_members.community_id AND c.is_private = false
        )
    );

DROP POLICY IF EXISTS "Admins can manage members" ON public.community_members;
CREATE POLICY "Admins can manage members"
    ON public.community_members FOR ALL USING (
        public.is_community_admin(community_id, auth.uid()) 
        OR public.has_role('admin')
    );

-- 4. Re-create community_channels policies
DROP POLICY IF EXISTS "Members can view channels" ON public.community_channels;
CREATE POLICY "Members can view channels"
    ON public.community_channels FOR SELECT USING (
        public.is_community_member(community_id, auth.uid()) 
        OR public.has_role('admin') 
        OR EXISTS (
            SELECT 1 FROM public.communities c WHERE c.id = public.community_channels.community_id AND c.is_private = false
        )
    );

DROP POLICY IF EXISTS "Admins can manage channels" ON public.community_channels;
CREATE POLICY "Admins can manage channels"
    ON public.community_channels FOR ALL USING (
        public.is_community_admin(community_id, auth.uid()) 
        OR public.has_role('admin')
    );

-- 5. Re-create community_messages policies
DROP POLICY IF EXISTS "Members can view messages" ON public.community_messages;
CREATE POLICY "Members can view messages"
    ON public.community_messages FOR SELECT USING (
        public.is_channel_member(channel_id, auth.uid()) 
        OR public.has_role('admin')
    );

DROP POLICY IF EXISTS "Members can insert messages" ON public.community_messages;
CREATE POLICY "Members can insert messages"
    ON public.community_messages FOR INSERT WITH CHECK (
        user_id = auth.uid() 
        AND public.is_channel_member(channel_id, auth.uid())
    );

DROP POLICY IF EXISTS "Authors and moderators can delete messages" ON public.community_messages;
CREATE POLICY "Authors and moderators can delete messages"
    ON public.community_messages FOR DELETE USING (
        user_id = auth.uid() 
        OR public.is_channel_moderator(channel_id, auth.uid()) 
        OR public.has_role('admin')
    );
