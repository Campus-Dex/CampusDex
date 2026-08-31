-- Class timetables. A class is a named group an admin creates by hand
-- ("BTech CSE 1st Year (A)") and puts students into manually. It holds exactly
-- one timetable image, so a student can never be shown another class's sheet.
--
-- Deliberately NOT the old academics module: `public.timetables` (subject /
-- day_of_week / period rows) was built in 006 and dropped in 165. This stores an
-- uploaded image, nothing structured.

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  image_url text,
  file_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.classes enable row level security;

drop policy if exists "Anyone can view classes" on public.classes;
create policy "Anyone can view classes"
  on public.classes for select using (true);

drop policy if exists "Admins manage classes" on public.classes;
create policy "Admins manage classes"
  on public.classes for all
  using (public.has_role('admin'))
  with check (public.has_role('admin'));

-- Membership lives on the profile, not in a join table: a student is in exactly
-- one class by construction, which is the whole point of the feature. Deleting a
-- class un-assigns its students and never touches the profiles themselves.
alter table public.profiles
  add column if not exists class_id uuid references public.classes(id) on delete set null;

create index if not exists profiles_class_id_idx on public.profiles(class_id);
