-- Migration 137: Admin Auto Community Access
-- Update security definer functions to automatically treat system admins and superadmins as members/admins of all communities.

CREATE OR REPLACE FUNCTION public.is_community_member(p_community_id UUID, p_user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.community_members 
        WHERE community_id = p_community_id AND user_id = p_user_id
    ) OR public.has_role('admin') OR public.has_role('superadmin');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_community_admin(p_community_id UUID, p_user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.community_members 
        WHERE community_id = p_community_id AND user_id = p_user_id AND role IN ('owner', 'admin')
    ) OR public.has_role('admin') OR public.has_role('superadmin');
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
    ) OR public.has_role('admin') OR public.has_role('superadmin');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
