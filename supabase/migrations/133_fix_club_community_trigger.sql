-- Fix Auto-create Club Community trigger function
-- Clubs table uses leader_id instead of owner_id
-- Safely handle null leader_id with fallback to auth.uid() or first admin profile

CREATE OR REPLACE FUNCTION public.handle_club_community()
RETURNS TRIGGER AS $$
DECLARE
    new_community_id UUID;
    v_owner_id UUID;
BEGIN
    v_owner_id := NEW.leader_id;
    IF v_owner_id IS NULL THEN
        v_owner_id := auth.uid();
    END IF;
    IF v_owner_id IS NULL THEN
        SELECT id INTO v_owner_id FROM public.profiles ORDER BY (role = 'admin') DESC, created_at ASC LIMIT 1;
    END IF;

    INSERT INTO public.communities (name, description, owner_id, is_private, community_type, linked_entity_id)
    VALUES (NEW.name, 'Official community for ' || NEW.name, v_owner_id, false, 'club', NEW.id)
    RETURNING id INTO new_community_id;
    
    INSERT INTO public.community_channels (community_id, name, description, position)
    VALUES 
        (new_community_id, 'announcements', 'Club updates', 0),
        (new_community_id, 'general', 'General discussion', 1),
        (new_community_id, 'projects', 'Club projects', 2),
        (new_community_id, 'events', 'Club events', 3);
        
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
