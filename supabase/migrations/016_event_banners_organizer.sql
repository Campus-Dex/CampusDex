-- Migration to add organizer_name and banner_url to events table
-- and set up the event_banners storage bucket.

ALTER TABLE events ADD COLUMN IF NOT EXISTS organizer_name TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS banner_url TEXT;

-- Create storage bucket for event banners
-- [REMOVED] Legacy Supabase Storage Bucket

-- Allow public read access to event_banners

-- [REMOVED] Legacy Supabase Storage Policy

-- Allow authenticated users to upload event banners

-- [REMOVED] Legacy Supabase Storage Policy
