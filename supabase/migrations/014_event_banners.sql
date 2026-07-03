-- Create event_banners table
CREATE TABLE IF NOT EXISTS event_banners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    badge TEXT NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT,
    date_text TEXT,
    time_text TEXT,
    location TEXT,
    image_url TEXT NOT NULL,
    going_count INTEGER DEFAULT 0,
    target_date TIMESTAMPTZ,
    is_active BOOLEAN DEFAULT true,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE event_banners ENABLE ROW LEVEL SECURITY;

-- Policies

-- Everyone can view active banners
DROP POLICY IF EXISTS "Public read access to event_banners" ON event_banners;
CREATE POLICY "Public read access to event_banners"
ON event_banners FOR SELECT
USING (true);

-- Admins have full access
DROP POLICY IF EXISTS "Admins have full access to event_banners" ON event_banners;
CREATE POLICY "Admins have full access to event_banners"
ON event_banners FOR ALL
USING (
    EXISTS (
        SELECT 1 FROM profiles
        WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM profiles
        WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

-- Create a storage bucket for event banner images if needed (optional)
-- [REMOVED] Legacy Supabase Storage Bucket


-- [REMOVED] Legacy Supabase Storage Policy


-- [REMOVED] Legacy Supabase Storage Policy


-- [REMOVED] Legacy Supabase Storage Policy


-- [REMOVED] Legacy Supabase Storage Policy
