-- ============================================================================
-- CampusDex — Library members, circulation rules and closures (187)
-- ----------------------------------------------------------------------------
-- Three small tables that together decide what a person may borrow and what a
-- late return costs.
--
-- Members are NOT registered separately. A library member is an existing
-- CampusDex profile with a thin overlay row, created lazily the first time
-- someone walks up to the desk. Department, semester, batch and photo stay on
-- `profiles` and are joined at query time — copying them here would give the
-- library a second, staler copy of the student directory, which is exactly the
-- problem a standalone ILS has and this module does not.
-- ============================================================================

-- ─── 1. Member overlay ─────────────────────────────────────────────────────

create table if not exists public.library_member_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  -- The library card number. Defaults to the roll number / employee ID, so the
  -- librarian can scan the card the student already carries.
  member_code text not null unique,
  member_category text not null check (member_category in ('student', 'faculty', 'staff', 'guest')),
  status text not null default 'active' check (status in ('active', 'suspended', 'expired')),
  suspension_reason text,
  -- Graduation or employment end. A member past this date may not borrow, but
  -- their outstanding loans stay active and keep accruing — see the clearance
  -- report. Null means no expiry.
  valid_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists library_member_profiles_status_idx
  on public.library_member_profiles(status);

-- ─── 2. Circulation rules ──────────────────────────────────────────────────
-- ONE row per member category, and that is the only dimension. Koha's
-- item-type x category x branch matrix is a support burden nobody at a single
-- college library needs; if a rule ever has to vary by item type, that is a new
-- migration and a deliberate decision.
--
-- Every money column is paise (100 = ₹1). Never store rupees as a float here.

create table if not exists public.library_circulation_rules (
  id uuid primary key default gen_random_uuid(),
  member_category text not null unique check (member_category in ('student', 'faculty', 'staff', 'guest')),
  loan_period_days integer not null check (loan_period_days between 1 and 730),
  max_copies integer not null check (max_copies between 0 and 100),
  max_renewals integer not null default 1 check (max_renewals >= 0),
  renewal_period_days integer not null check (renewal_period_days between 1 and 730),
  fine_per_day_paise integer not null check (fine_per_day_paise >= 0),
  grace_days integer not null default 0 check (grace_days >= 0),
  -- Null means uncapped.
  max_fine_per_loan_paise integer check (max_fine_per_loan_paise >= 0),
  -- Outstanding dues above this block new issues. Null means never block.
  block_threshold_paise integer check (block_threshold_paise >= 0),
  block_on_overdue boolean not null default true,
  -- Reservation settings are read by phase 5; the columns land now so the rules
  -- screen does not need a second migration.
  reservations_allowed boolean not null default true,
  max_active_reservations integer not null default 2 check (max_active_reservations >= 0),
  reservation_hold_hours integer not null default 48 check (reservation_hold_hours > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Seed. The student fine rate is taken from the rate the library is charging
-- TODAY (library_settings.fine_per_day, ₹5) rather than the spec's ₹1 default:
-- a schema migration must not quietly re-price the campus.
insert into public.library_circulation_rules (
  member_category, loan_period_days, max_copies, max_renewals, renewal_period_days,
  fine_per_day_paise, grace_days, max_fine_per_loan_paise, block_threshold_paise, block_on_overdue
)
select 'student',
       coalesce((select loan_days from public.library_settings), 14),
       3, 1,
       coalesce((select loan_days from public.library_settings), 14),
       coalesce((select round(fine_per_day * 100)::int from public.library_settings), 500),
       0, 50000, 10000, true
on conflict (member_category) do nothing;

insert into public.library_circulation_rules (
  member_category, loan_period_days, max_copies, max_renewals, renewal_period_days,
  fine_per_day_paise, grace_days, max_fine_per_loan_paise, block_threshold_paise, block_on_overdue
) values
  -- Faculty keep books a term and are not fined; chasing a professor for ₹5 is
  -- not a fight the librarian wants to pick.
  ('faculty', 90, 10, 2, 90, 0, 7, null, null, false),
  ('staff',   30,  5, 1, 30,
   coalesce((select round(fine_per_day * 100)::int from public.library_settings), 500),
   3, 50000, 20000, true)
on conflict (member_category) do nothing;

-- ─── 3. Closures ───────────────────────────────────────────────────────────
-- Indian academic calendars have three-week breaks. Fining a student ₹5/day
-- across a vacation the library was shut for produces a dispute that lands on
-- the principal's desk, so closure days are excluded from fine accrual and
-- pushed past when a due date lands on one.

create table if not exists public.library_closures (
  id uuid primary key default gen_random_uuid(),
  closure_date date not null unique,
  reason text,
  created_at timestamptz not null default now()
);

-- ─── 4. Settings ───────────────────────────────────────────────────────────
-- library_settings already exists (184) as a single-row table. The fine rate
-- and loan length move to the rules table above; they stay here until the
-- legacy desk is cut over, then 190 drops them.

alter table public.library_settings
  add column if not exists library_name text not null default 'Library',
  add column if not exists accession_prefix text,
  add column if not exists receipt_prefix text not null default 'LIB',
  add column if not exists lost_processing_fee_paise integer not null default 0,
  add column if not exists isbn_lookup_enabled boolean not null default true;

-- ─── 5. RLS ────────────────────────────────────────────────────────────────

alter table public.library_member_profiles enable row level security;
alter table public.library_circulation_rules enable row level security;
alter table public.library_closures enable row level security;

-- A member sees their own card; the desk sees everyone's.
drop policy if exists "Members view own card" on public.library_member_profiles;
create policy "Members view own card"
  on public.library_member_profiles for select
  using (user_id = (select auth.uid()) or public.is_library_staff());

drop policy if exists "Librarians manage members" on public.library_member_profiles;
create policy "Librarians manage members"
  on public.library_member_profiles for all
  using (public.has_role('librarian'))
  with check (public.has_role('librarian'));

-- Rules and closures are readable by everyone: a student's own page shows the
-- loan length, the fine rate and why a due date skipped a week.
drop policy if exists "Anyone can read circulation rules" on public.library_circulation_rules;
create policy "Anyone can read circulation rules"
  on public.library_circulation_rules for select using (true);

drop policy if exists "Staff set circulation rules" on public.library_circulation_rules;
create policy "Staff set circulation rules"
  on public.library_circulation_rules for all
  using (public.has_role('librarian') or public.has_role('admin') or public.has_role('superadmin'))
  with check (public.has_role('librarian') or public.has_role('admin') or public.has_role('superadmin'));

drop policy if exists "Anyone can read closures" on public.library_closures;
create policy "Anyone can read closures"
  on public.library_closures for select using (true);

drop policy if exists "Staff set closures" on public.library_closures;
create policy "Staff set closures"
  on public.library_closures for all
  using (public.has_role('librarian') or public.has_role('admin') or public.has_role('superadmin'))
  with check (public.has_role('librarian') or public.has_role('admin') or public.has_role('superadmin'));

-- ─── 6. Accession number generator ─────────────────────────────────────────
-- Wraps the sequence from 186 with the prefix from settings, so the format
-- lives in one place and two librarians adding copies at the same moment can
-- never mint the same number. Returns p_count numbers in one round trip.

-- Returns an array rather than SETOF: PostgREST hands a scalar array straight
-- back to the client as a JSON array, with no row-object wrapper to unpick.
create or replace function public.library_next_accession(p_count integer)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text;
begin
  if not public.has_role('librarian') then
    raise exception 'Only the librarian may mint accession numbers';
  end if;

  select coalesce(accession_prefix, '') into v_prefix from public.library_settings limit 1;

  return array(
    select v_prefix || lpad(nextval('public.library_accession_seq')::text, 6, '0')
    from generate_series(1, greatest(coalesce(p_count, 1), 1))
  );
end;
$$;

revoke all on function public.library_next_accession(integer) from anon;
grant execute on function public.library_next_accession(integer) to authenticated;
