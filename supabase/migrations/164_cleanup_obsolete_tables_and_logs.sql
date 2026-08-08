-- 164_cleanup_obsolete_tables_and_logs.sql — Purge legacy module tables and sanitize old logs

-- 1. Drop legacy GVAC tables
DROP TABLE IF EXISTS public.gvac_certificates CASCADE;
DROP TABLE IF EXISTS public.gvac_resources CASCADE;
DROP TABLE IF EXISTS public.gvac_attendance CASCADE;
DROP TABLE IF EXISTS public.gvac_sessions CASCADE;
DROP TABLE IF EXISTS public.gvac_allocations CASCADE;
DROP TABLE IF EXISTS public.gvac_preference_choices CASCADE;
DROP TABLE IF EXISTS public.gvac_preference_submissions CASCADE;
DROP TABLE IF EXISTS public.gvac_courses CASCADE;
DROP TABLE IF EXISTS public.gvac_settings CASCADE;

-- 2. Drop legacy Alumni & Placement tables
DROP TABLE IF EXISTS public.alumni_stories CASCADE;
DROP TABLE IF EXISTS public.job_referrals CASCADE;
DROP TABLE IF EXISTS public.mentorship_requests CASCADE;
DROP TABLE IF EXISTS public.alumni_profiles CASCADE;
DROP TABLE IF EXISTS public.mock_interviews CASCADE;
DROP TABLE IF EXISTS public.placement_records CASCADE;
DROP TABLE IF EXISTS public.internship_applications CASCADE;
DROP TABLE IF EXISTS public.internship_listings CASCADE;
DROP TABLE IF EXISTS public.resumes CASCADE;

-- 3. Drop deprecated AI chat sessions
DROP TABLE IF EXISTS public.ai_chat_sessions CASCADE;

-- 4. Clean up old activity logs (keep last 30 days)
DELETE FROM public.activity_logs 
WHERE created_at < NOW() - INTERVAL '30 days';

-- 5. Clean up old read notifications
DELETE FROM public.notifications 
WHERE is_read = true AND created_at < NOW() - INTERVAL '14 days';
