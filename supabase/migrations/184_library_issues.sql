-- ============================================================================
-- CampusDex — Library desk (184)
-- ----------------------------------------------------------------------------
-- A `librarian` account issues books to students and takes them back. One row
-- per copy handed over, holding the two dates the student needs to see: when it
-- went out and when it is due. Returning sets `returned_on` instead of deleting
-- the row, so the student's list only ever shows what they are actually holding.
--
-- There is deliberately NO book catalogue. Without copy identity there is
-- nothing to be unique on, so `book_title` is free text the librarian types.
-- ============================================================================

-- ─── 1. The librarian role ─────────────────────────────────────────────────
-- profiles.role is text + CHECK, not an enum. Same drop-then-recreate pattern
-- as 074 so this is idempotent and tolerates the auto-generated name.

DO $$
DECLARE con_name text;
BEGIN
  SELECT constraint_name INTO con_name
  FROM information_schema.table_constraints
  WHERE table_schema = 'public'
    AND table_name = 'profiles'
    AND constraint_name LIKE '%profiles_role_check%'
  LIMIT 1;

  IF con_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.profiles DROP CONSTRAINT ' || quote_ident(con_name);
  END IF;
END $$;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('user', 'student', 'alumni', 'faculty', 'club_leader', 'admin', 'superadmin', 'librarian'));

-- ─── 2. Loans ──────────────────────────────────────────────────────────────

create table if not exists public.library_issues (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  book_title text not null,
  issued_on date not null default current_date,
  due_on date not null,
  returned_on date,
  -- The fine AMOUNT is never stored: it is a pure function of due_on, the end
  -- date, and the current rate, and it freezes on its own once returned_on is
  -- set. Only whether it has been settled needs recording.
  fine_paid boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.library_issues
  add column if not exists fine_paid boolean not null default false;

create index if not exists library_issues_student_idx
  on public.library_issues(student_id, returned_on);

alter table public.library_issues enable row level security;

-- public.has_role() is EXACT string equality, so has_role('admin') is false for
-- a superadmin. Reads need all three staff roles, hence a helper rather than a
-- three-term OR repeated in every policy.
create or replace function public.is_library_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and role in ('admin', 'superadmin', 'librarian')
  );
$$;

revoke all on function public.is_library_staff() from anon;

-- A loan record is personal: the borrower reads their own, staff read all.
drop policy if exists "Students view own issues" on public.library_issues;
create policy "Students view own issues"
  on public.library_issues for select
  using (student_id = auth.uid() or public.is_library_staff());

-- Writing is narrower than reading on purpose: admins keep oversight of the
-- library but do not work the desk. Exact equality is the right semantics here
-- — librarian has no super-tier above it.
drop policy if exists "Admins manage issues" on public.library_issues;
drop policy if exists "Library staff manage issues" on public.library_issues;
create policy "Librarians manage issues"
  on public.library_issues for all
  using (public.has_role('librarian'))
  with check (public.has_role('librarian'));

-- ─── 3. Settings (single row) ──────────────────────────────────────────────
-- The overdue rate is campus policy, so an admin owns it, not the librarian.

create table if not exists public.library_settings (
  id boolean primary key default true check (id),
  fine_per_day numeric(6,2) not null default 5 check (fine_per_day >= 0),
  loan_days integer not null default 14 check (loan_days between 1 and 365),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.library_settings (id) values (true) on conflict (id) do nothing;

alter table public.library_settings enable row level security;

-- Every signed-in user reads the rate: a student's own page shows the fine it
-- produces. Only admins change it.
drop policy if exists "Anyone can read library settings" on public.library_settings;
create policy "Anyone can read library settings"
  on public.library_settings for select using (true);

drop policy if exists "Admins set library settings" on public.library_settings;
create policy "Admins set library settings"
  on public.library_settings for all
  using (public.has_role('admin') or public.has_role('superadmin'))
  with check (public.has_role('admin') or public.has_role('superadmin'));
