-- Library issues. One row per copy an admin/librarian hands to a student, with
-- the dates the student needs to see: when it went out and when it is due back.
-- Returning a book sets `returned_on` rather than deleting the row, so the
-- student's list only ever shows what they are actually holding.

create table if not exists public.library_issues (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  book_title text not null,
  issued_on date not null default current_date,
  due_on date not null,
  returned_on date,
  created_at timestamptz not null default now()
);

create index if not exists library_issues_student_idx
  on public.library_issues(student_id, returned_on);

alter table public.library_issues enable row level security;

-- A loan record is personal: only the borrower and admins may read it.
drop policy if exists "Students view own issues" on public.library_issues;
create policy "Students view own issues"
  on public.library_issues for select
  using (student_id = auth.uid() or public.has_role('admin'));

drop policy if exists "Admins manage issues" on public.library_issues;
create policy "Admins manage issues"
  on public.library_issues for all
  using (public.has_role('admin'))
  with check (public.has_role('admin'));
