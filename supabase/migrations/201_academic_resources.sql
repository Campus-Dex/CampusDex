-- Syllabus and previous-year question papers. An admin uploads a PDF or image (ImageKit,
-- same as class timetables) tagged with a course + semester; students browse
-- them under /academics. One table for both kinds — they differ only in the
-- optional exam year on PYQs.

create table if not exists public.academic_resources (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('syllabus', 'pyq')),
  title text not null,
  course text not null,
  semester smallint not null check (semester between 1 and 12),
  exam_year smallint,
  file_url text not null,
  file_id text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists academic_resources_kind_course_idx on public.academic_resources(kind, course);

alter table public.academic_resources enable row level security;

drop policy if exists "Signed-in users view academic resources" on public.academic_resources;
create policy "Signed-in users view academic resources"
  on public.academic_resources for select to authenticated using (true);

drop policy if exists "Admins manage academic resources" on public.academic_resources;
create policy "Admins manage academic resources"
  on public.academic_resources for all
  using (public.has_role('admin'))
  with check (public.has_role('admin'));
