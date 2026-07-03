-- ─── ImageKit File ID Columns ───────────────────────────────────────
-- Stores ImageKit fileId alongside URLs for reliable file deletion.
-- Only new uploads will populate these columns. Existing Supabase Storage
-- URLs remain unchanged and these columns will be NULL for legacy data.

-- Profiles: avatar
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar_file_id TEXT;

-- Events: banner & certificate template
ALTER TABLE events ADD COLUMN IF NOT EXISTS banner_file_id TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS certificate_template_file_id TEXT;

-- Clubs: logo & banner
ALTER TABLE clubs ADD COLUMN IF NOT EXISTS logo_file_id TEXT;
ALTER TABLE clubs ADD COLUMN IF NOT EXISTS banner_file_id TEXT;

-- Certificates: generated event certificates
ALTER TABLE certificates ADD COLUMN IF NOT EXISTS image_file_id TEXT;

-- External certificates (certificate repo)
ALTER TABLE certificates_external ADD COLUMN IF NOT EXISTS certificate_file_id TEXT;

-- Rewards (campus store)
ALTER TABLE rewards ADD COLUMN IF NOT EXISTS image_file_id TEXT;

-- Club announcements
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'club_announcements') THEN
    ALTER TABLE club_announcements ADD COLUMN IF NOT EXISTS attachment_file_id TEXT;
  END IF;
END $$;

-- Subject resources
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'subject_resources') THEN
    ALTER TABLE subject_resources ADD COLUMN IF NOT EXISTS file_id TEXT;
  END IF;
END $$;

-- Banners (admin promotional banners)
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'banners') THEN
    ALTER TABLE banners ADD COLUMN IF NOT EXISTS image_file_id TEXT;
  END IF;
END $$;
