-- Migration 151: Add display_order column to clubs table for manual admin ordering
ALTER TABLE clubs ADD COLUMN IF NOT EXISTS display_order INTEGER DEFAULT 0;

-- Index display_order for fast sorting
CREATE INDEX IF NOT EXISTS idx_clubs_display_order ON clubs(display_order);
