-- PYQs are grouped into per-subject folders ("Multimedia Technology" holds
-- every year's paper). Syllabus rows are one file per subject already, so
-- their title IS the subject and this column stays null for them.
alter table public.academic_resources add column if not exists subject text;

create index if not exists academic_resources_subject_idx on public.academic_resources(kind, course, subject);
