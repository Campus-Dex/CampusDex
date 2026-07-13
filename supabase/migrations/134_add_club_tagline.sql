-- Add tagline column to both legacy and multi-tenant clubs tables
ALTER TABLE public.clubs ADD COLUMN IF NOT EXISTS tagline text;
ALTER TABLE app.clubs ADD COLUMN IF NOT EXISTS tagline text;
