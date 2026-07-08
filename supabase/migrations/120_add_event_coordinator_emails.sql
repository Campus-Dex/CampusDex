-- Add coordinator email columns to events table
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS faculty_coordinators_emails text[] DEFAULT '{}';
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS student_coordinators_emails text[] DEFAULT '{}';
