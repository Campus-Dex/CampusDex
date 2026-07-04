-- Allow nullable roll_no for non-student roles (faculty, admins)
ALTER TABLE public.profiles ALTER COLUMN roll_no DROP NOT NULL;
