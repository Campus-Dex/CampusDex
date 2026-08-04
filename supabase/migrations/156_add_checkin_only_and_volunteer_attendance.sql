-- 156_add_checkin_only_and_volunteer_attendance.sql

-- Add checkin_only column to events table
ALTER TABLE public.events 
ADD COLUMN IF NOT EXISTS checkin_only BOOLEAN DEFAULT FALSE;

-- Add check_in_time and check_out_time to event_volunteers table
ALTER TABLE public.event_volunteers 
ADD COLUMN IF NOT EXISTS check_in_time TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS check_out_time TIMESTAMPTZ;
