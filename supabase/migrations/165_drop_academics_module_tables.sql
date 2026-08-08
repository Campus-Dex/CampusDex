-- 165_drop_academics_module_tables.sql — Purge legacy Academics module tables

DROP TABLE IF EXISTS public.attendance_records CASCADE;
DROP TABLE IF EXISTS public.assignment_submissions CASCADE;
DROP TABLE IF EXISTS public.assignments CASCADE;
DROP TABLE IF EXISTS public.exam_marks CASCADE;
DROP TABLE IF EXISTS public.student_subjects CASCADE;
DROP TABLE IF EXISTS public.faculty_subjects CASCADE;
DROP TABLE IF EXISTS public.subject_resources CASCADE;
DROP TABLE IF EXISTS public.subjects CASCADE;
DROP TABLE IF EXISTS public.timetables CASCADE;
DROP TABLE IF EXISTS public.student_batches CASCADE;
DROP TABLE IF EXISTS public.departments CASCADE;
