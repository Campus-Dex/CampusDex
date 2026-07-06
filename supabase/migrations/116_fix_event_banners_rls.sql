-- Migration to update event_banners RLS policy to allow both admins and superadmins
DROP POLICY IF EXISTS "Admins have full access to event_banners" ON event_banners;
CREATE POLICY "Admins have full access to event_banners"
ON event_banners FOR ALL
USING (
    EXISTS (
        SELECT 1 FROM profiles
        WHERE profiles.id = auth.uid() AND profiles.role IN ('admin', 'superadmin')
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM profiles
        WHERE profiles.id = auth.uid() AND profiles.role IN ('admin', 'superadmin')
    )
);
