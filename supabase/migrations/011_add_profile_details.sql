-- 011_add_profile_details.sql
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS course text,
ADD COLUMN IF NOT EXISTS semester integer,
ADD COLUMN IF NOT EXISTS phone text;
