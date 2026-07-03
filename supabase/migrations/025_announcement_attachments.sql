-- Migration: Add attachments to club announcements
ALTER TABLE public.club_announcements
ADD COLUMN IF NOT EXISTS attachment_url TEXT,
ADD COLUMN IF NOT EXISTS attachment_type TEXT;

-- Storage Bucket for Announcements
-- [REMOVED] Legacy Supabase Storage Bucket

-- Storage Policies

-- [REMOVED] Legacy Supabase Storage Policy


-- [REMOVED] Legacy Supabase Storage Policy


-- [REMOVED] Legacy Supabase Storage Policy

-- RLS Policy for Deleting Announcements
DROP POLICY IF EXISTS "Club leaders can delete announcements" ON public.club_announcements;
CREATE POLICY "Club leaders can delete announcements"
    ON public.club_announcements FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM public.club_members
            WHERE club_id = public.club_announcements.club_id
            AND user_id = auth.uid()
            AND role IN ('leader', 'president', 'vice_president', 'secretary')
        )
        OR 
        EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid()
            AND role = 'admin'
        )
    );
