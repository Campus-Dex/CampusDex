-- Batch management. `student_batches` was dropped earlier but admin.ts still
-- queried it; this recreates it as the canonical *option list* for batches.
--
-- profiles.batch (text) stays the assignment field — every read path already uses
-- it and 133 students have values there. This table only decides which names are
-- offered in the dropdown, so deleting a batch never touches a student row.

create table if not exists public.student_batches (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  status text not null default 'active' check (status in ('active', 'graduated')),
  created_at timestamptz not null default now()
);

alter table public.student_batches enable row level security;

drop policy if exists "Anyone can view batches" on public.student_batches;
create policy "Anyone can view batches"
  on public.student_batches for select using (true);

drop policy if exists "Admins manage batches" on public.student_batches;
create policy "Admins manage batches"
  on public.student_batches for all
  using (public.has_role('admin'))
  with check (public.has_role('admin'));

-- Seed from what students already typed, so every value currently in use stays
-- selectable. Typo'd batches come along too; an admin can delete those entries.
insert into public.student_batches (name)
select distinct btrim(batch) from public.profiles
where batch is not null and btrim(batch) <> ''
on conflict (name) do nothing;

-- Promotion needs column arithmetic, which PostgREST cannot express. Caps match
-- the app's ranges: 4 years, 8 semesters. One academic year = two semesters.
create or replace function public.promote_batch(batch_name text)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  promoted integer;
begin
  if not public.has_role('admin') then
    raise exception 'Unauthorized';
  end if;

  update public.profiles
     set year = least(coalesce(year, 0) + 1, 4),
         semester = least(coalesce(semester, 0) + 2, 8),
         updated_at = now()
   where btrim(batch) = btrim(batch_name)
     and coalesce(year, 0) < 4;

  get diagnostics promoted = row_count;
  return promoted;
end;
$$;
