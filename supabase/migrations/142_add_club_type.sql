-- Migration: Add type column to clubs table (club vs cell)
ALTER TABLE public.clubs ADD COLUMN IF NOT EXISTS type text DEFAULT 'club';

-- Update existing cells if category or name matches
UPDATE public.clubs SET type = 'cell' WHERE LOWER(category) = 'cell' OR LOWER(name) LIKE '%cell%';
