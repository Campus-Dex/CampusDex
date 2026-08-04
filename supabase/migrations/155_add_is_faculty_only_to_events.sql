-- 155_add_is_faculty_only_to_events.sql

ALTER TABLE public.events 
ADD COLUMN IF NOT EXISTS is_faculty_only BOOLEAN DEFAULT FALSE;
