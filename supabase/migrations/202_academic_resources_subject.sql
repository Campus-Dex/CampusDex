-- PYQs are grouped into per-subject folders ("Multimedia Technology" holds
-- every year's paper). Syllabus rows are one file per subject already, so
-- their title IS the subject and this column stays null for them.
alter table public.academic_resources add column if not exists subject text;

create index if not exists academic_resources_subject_idx on public.academic_resources(kind, course, subject);

-- Exam "year" is really a label — "2024-25", "May 2025", "2025 (Reappear)" — so text.
alter table public.academic_resources alter column exam_year type text using exam_year::text;
