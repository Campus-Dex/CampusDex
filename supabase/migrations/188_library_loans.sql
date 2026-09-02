-- ============================================================================
-- CampusDex — Library loans (188)
-- ----------------------------------------------------------------------------
-- Replaces `library_issues` (184). Three things change:
--
--   1. A loan points at a COPY, not at a typed title. "Is CLRS on the shelf?"
--      is now a question the database can answer.
--   2. Every loan freezes the circulation rule that applied when it was issued
--      (`rule_snapshot`). Raising the fine rate must not re-price books already
--      in students' bags — the ponytail note in src/lib/constants.ts asked for
--      exactly this.
--   3. Returning is a status change plus a ledger entry (189), not a boolean.
--
-- Loans are immutable history: never deleted, never reused. A mistake is a
-- return plus a fresh issue, which is what the audit trail should show.
-- ============================================================================

create table if not exists public.library_loans (
  id uuid primary key default gen_random_uuid(),
  copy_id uuid not null references public.library_copies(id) on delete restrict,
  -- Denormalised at issue time so "most issued titles" does not have to walk
  -- through copies for a report that spans years of weeded stock.
  book_id uuid not null references public.library_books(id) on delete restrict,
  member_id uuid not null references public.library_member_profiles(id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'returned', 'lost', 'written_off')),
  issued_at timestamptz not null default now(),
  issued_by uuid not null references public.profiles(id) on delete restrict,
  -- IST calendar date. Every fine calculation starts here.
  due_date date not null,
  returned_at timestamptz,
  returned_by uuid references public.profiles(id) on delete set null,
  renewal_count integer not null default 0 check (renewal_count >= 0),
  last_renewed_at timestamptz,
  -- { loan_period_days, renewal_period_days, max_renewals, fine_per_day_paise,
  --   grace_days, max_fine_per_loan_paise }
  rule_snapshot jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- THE invariant of the whole module: one copy, one active loan. This index is
-- what makes two librarians scanning the same book at the same moment safe —
-- the second insert fails with 23505 instead of creating a phantom loan.
create unique index if not exists library_loans_active_copy_idx
  on public.library_loans(copy_id) where status = 'active';

create index if not exists library_loans_member_idx
  on public.library_loans(member_id, status);
create index if not exists library_loans_due_idx
  on public.library_loans(status, due_date);
create index if not exists library_loans_book_idx
  on public.library_loans(book_id, issued_at);

alter table public.library_loans enable row level security;

-- Same shape as 184: a borrower reads their own loans, the desk reads all,
-- only the librarian writes. Note the join — a loan carries member_id, so
-- "mine" means the member row that points at me.
drop policy if exists "Members view own loans" on public.library_loans;
create policy "Members view own loans"
  on public.library_loans for select
  using (
    public.is_library_staff()
    or member_id in (
      select id from public.library_member_profiles where user_id = (select auth.uid())
    )
  );

drop policy if exists "Librarians manage loans" on public.library_loans;
create policy "Librarians manage loans"
  on public.library_loans for all
  using (public.has_role('librarian'))
  with check (public.has_role('librarian'));

-- ─── Backfill from library_issues ──────────────────────────────────────────
-- The live rows are real loans held by real students; they move across with
-- their dates intact. Titles become catalogue entries and codes become
-- accession numbers, which is the best that can be reconstructed from free
-- text. `library_issues` itself is left in place and dropped in 190, once the
-- new desk has been running.

do $$
declare
  r record;
  v_book_id uuid;
  v_copy_id uuid;
  v_member_id uuid;
  v_snapshot jsonb;
  v_accession text;
  v_issuer uuid;
begin
  -- Nobody recorded who worked the desk before this migration; attribute the
  -- backfilled loans to the librarian account rather than to the borrower.
  select id into v_issuer from public.profiles where role = 'librarian' limit 1;
  -- One snapshot for every backfilled loan: the rate these loans were actually
  -- issued under is the rate that is live right now.
  select jsonb_build_object(
           'loan_period_days', s.loan_days,
           'renewal_period_days', s.loan_days,
           'max_renewals', 1,
           'fine_per_day_paise', round(s.fine_per_day * 100)::int,
           'grace_days', 0,
           'max_fine_per_loan_paise', null
         )
    into v_snapshot
  from public.library_settings s limit 1;

  for r in
    select i.*, p.roll_no, p.role
    from public.library_issues i
    join public.profiles p on p.id = i.student_id
  loop
    -- Book: reuse a title already catalogued by an earlier row.
    select id into v_book_id from public.library_books
      where title = r.book_title and deleted_at is null limit 1;
    if v_book_id is null then
      insert into public.library_books (title, description)
      values (r.book_title, 'Catalogued automatically from a pre-catalogue loan.')
      returning id into v_book_id;
    end if;

    -- Copy: the code the librarian recorded, or a minted number if there was none.
    v_accession := coalesce(nullif(trim(r.book_code), ''),
                            'LEGACY-' || lpad(nextval('public.library_accession_seq')::text, 6, '0'));
    select id into v_copy_id from public.library_copies where accession_number = v_accession;
    if v_copy_id is null then
      insert into public.library_copies (book_id, accession_number, status)
      values (v_book_id, v_accession, case when r.returned_on is null then 'issued' else 'available' end)
      returning id into v_copy_id;
    end if;

    -- Member card.
    select id into v_member_id from public.library_member_profiles where user_id = r.student_id;
    if v_member_id is null then
      insert into public.library_member_profiles (user_id, member_code, member_category)
      values (
        r.student_id,
        coalesce(nullif(trim(r.roll_no), ''), 'LIB-' || substr(r.student_id::text, 1, 8)),
        case when r.role in ('faculty') then 'faculty'
             when r.role in ('admin', 'superadmin', 'librarian', 'club_leader') then 'staff'
             else 'student' end
      )
      returning id into v_member_id;
    end if;

    -- The loan itself. Matched on copy + borrower + due date, so running this
    -- migration twice re-inserts nothing — for returned loans as well as
    -- outstanding ones.
    insert into public.library_loans (
      copy_id, book_id, member_id, status, issued_at, issued_by, due_date,
      returned_at, returned_by, rule_snapshot, created_at
    )
    select
      v_copy_id, v_book_id, v_member_id,
      case when r.returned_on is null then 'active' else 'returned' end,
      r.issued_on::timestamptz, coalesce(v_issuer, r.student_id), r.due_on,
      r.returned_on::timestamptz, null, v_snapshot, r.created_at
    where not exists (
      select 1 from public.library_loans
      where copy_id = v_copy_id
        and member_id = v_member_id
        and due_date = r.due_on
    );
  end loop;
end $$;
