-- ============================================================================
-- CampusDex — Library fine ledger and circulation transactions (189)
-- ----------------------------------------------------------------------------
-- The ledger is append-only and is the ONLY record of what a member owes.
-- There is no balance column anywhere in this module, and there must never be
-- one: a stored balance and a list of charges disagree eventually, and when
-- they do, the librarian is arguing with a student holding a receipt.
--
-- Sign convention: POSITIVE increases what the member owes (a fine, a
-- replacement charge), NEGATIVE decreases it (a payment, a waiver). A mistake
-- is corrected by inserting a 'reversal' row that points at the bad entry —
-- never by editing or deleting it. The triggers below enforce that.
--
-- All amounts are integer paise. 100 = ₹1.
-- ============================================================================

create table if not exists public.library_fine_ledger (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.library_member_profiles(id) on delete restrict,
  -- Null for standalone charges that belong to no loan (a lost membership
  -- card, a photocopy bill).
  loan_id uuid references public.library_loans(id) on delete restrict,
  entry_type text not null check (entry_type in ('accrual', 'payment', 'waiver', 'adjustment', 'reversal')),
  amount_paise integer not null,
  reason_code text not null check (reason_code in (
    'overdue_fine', 'lost_replacement', 'damage_charge', 'processing_fee',
    'cash_payment', 'upi_payment', 'online_payment', 'goodwill_waiver', 'admin_correction'
  )),
  reason_note text,
  -- The last day this accrual covers. Set only on accrual rows; it is half of
  -- the idempotency key that makes the nightly sweep safe to re-run.
  accrual_through_date date,
  receipt_no text,
  payment_method text check (payment_method in ('cash', 'upi', 'card', 'online', 'adjustment')),
  payment_reference text,
  reverses_entry_id uuid references public.library_fine_ledger(id) on delete restrict,
  created_at timestamptz not null default now(),
  -- Null means the nightly accrual sweep wrote it; every human action carries
  -- the staff member who took it.
  created_by uuid references public.profiles(id) on delete set null,

  -- Money moves in the direction its type says it does.
  constraint library_ledger_sign_check check (
    (entry_type = 'accrual' and amount_paise > 0)
    or (entry_type in ('payment', 'waiver') and amount_paise < 0)
    or entry_type in ('adjustment', 'reversal')
  ),
  -- Waivers and adjustments are the disputed ones. They do not get to be
  -- anonymous: say why, in writing, or the row does not go in.
  constraint library_ledger_note_check check (
    entry_type not in ('waiver', 'adjustment') or coalesce(btrim(reason_note), '') <> ''
  ),
  constraint library_ledger_reversal_check check (
    entry_type <> 'reversal' or reverses_entry_id is not null
  ),
  constraint library_ledger_accrual_date_check check (
    entry_type = 'accrual' or accrual_through_date is null
  )
);

-- THE idempotency key. One accrual per loan per day, so running the sweep
-- three times — or running it hourly, as this deployment does — charges the
-- student once. Non-negotiable.
create unique index if not exists library_ledger_accrual_idx
  on public.library_fine_ledger(loan_id, accrual_through_date)
  where entry_type = 'accrual';

create unique index if not exists library_ledger_receipt_idx
  on public.library_fine_ledger(receipt_no) where receipt_no is not null;

create index if not exists library_ledger_member_idx
  on public.library_fine_ledger(member_id, created_at desc);
create index if not exists library_ledger_loan_idx
  on public.library_fine_ledger(loan_id);

-- ─── Receipt numbers ───────────────────────────────────────────────────────
-- A sequence, filled in by a trigger: the app never reads-then-writes a
-- counter, so two payments taken at the same moment cannot share a receipt.

create sequence if not exists public.library_receipt_seq;

create or replace function public.library_fill_receipt_no()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text;
begin
  if new.entry_type = 'payment' and new.receipt_no is null then
    select coalesce(receipt_prefix, 'LIB') into v_prefix from public.library_settings limit 1;
    new.receipt_no := coalesce(v_prefix, 'LIB') || '-' ||
                      lpad(nextval('public.library_receipt_seq')::text, 6, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists library_ledger_receipt_trg on public.library_fine_ledger;
create trigger library_ledger_receipt_trg
  before insert on public.library_fine_ledger
  for each row execute function public.library_fill_receipt_no();

-- ─── Immutability ──────────────────────────────────────────────────────────
-- Belt and braces: the grants stop the API, the trigger stops everything else
-- including a well-meaning SQL-editor session.

create or replace function public.library_ledger_is_append_only()
returns trigger
language plpgsql
as $$
begin
  raise exception 'library_fine_ledger is append-only: correct a mistake with a reversal row';
end;
$$;

drop trigger if exists library_ledger_immutable_trg on public.library_fine_ledger;
create trigger library_ledger_immutable_trg
  before update or delete on public.library_fine_ledger
  for each row execute function public.library_ledger_is_append_only();

-- ─── Balance ───────────────────────────────────────────────────────────────
-- Derived, always. A reversal cancels its target, so BOTH rows drop out of the
-- sum — the pair nets to zero and neither should colour the balance.

create or replace function public.library_member_balance(p_member_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(l.amount_paise), 0)::int
  from public.library_fine_ledger l
  where l.member_id = p_member_id
    and l.entry_type <> 'reversal'
    and l.id not in (
      select reverses_entry_id from public.library_fine_ledger
      where reverses_entry_id is not null
    );
$$;

grant execute on function public.library_member_balance(uuid) to authenticated;

-- ─── RLS ───────────────────────────────────────────────────────────────────

alter table public.library_fine_ledger enable row level security;

drop policy if exists "Members view own ledger" on public.library_fine_ledger;
create policy "Members view own ledger"
  on public.library_fine_ledger for select
  using (
    public.is_library_staff()
    or member_id in (
      select id from public.library_member_profiles where user_id = (select auth.uid())
    )
  );

drop policy if exists "Librarians write ledger" on public.library_fine_ledger;
create policy "Librarians write ledger"
  on public.library_fine_ledger for insert
  with check (public.has_role('librarian'));

revoke update, delete on public.library_fine_ledger from authenticated, anon;

-- ============================================================================
-- Circulation transactions
-- ----------------------------------------------------------------------------
-- Issuing and returning each touch two or three tables and must not half-
-- happen: a copy marked issued with no loan row is a book nobody can return.
-- Postgres gives us one transaction per function call, so these live in SQL.
--
-- The fine is computed in TypeScript (src/lib/library/fines.ts) and passed in,
-- so there is exactly ONE implementation of the fine rules — shared by the
-- desk, the student's page and the nightly sweep. These functions are
-- librarian-gated, so the amount cannot come from a borrower.
-- ============================================================================

create or replace function public.library_issue(
  p_member_id uuid,
  p_copy_id uuid,
  p_due_date date,
  p_snapshot jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_book_id uuid;
  v_status text;
  v_loan_id uuid;
begin
  if not public.has_role('librarian') then
    raise exception 'FORBIDDEN: only the librarian may issue a book';
  end if;

  -- Lock the copy for the duration: two desks scanning the same book serialise
  -- here, and the loser sees the updated status rather than a stale read.
  select book_id, status into v_book_id, v_status
  from public.library_copies
  where id = p_copy_id and deleted_at is null
  for update;

  if not found then raise exception 'COPY_NOT_FOUND'; end if;
  if v_status not in ('available', 'reserved_hold') then
    raise exception 'COPY_NOT_AVAILABLE';
  end if;

  -- If this raises 23505 it is library_loans_active_copy_idx: the copy is
  -- already out. The action maps that to COPY_NOT_AVAILABLE.
  insert into public.library_loans (copy_id, book_id, member_id, issued_by, due_date, rule_snapshot)
  values (p_copy_id, v_book_id, p_member_id, (select auth.uid()), p_due_date, p_snapshot)
  returning id into v_loan_id;

  update public.library_copies
  set status = 'issued', updated_at = now()
  where id = p_copy_id;

  return v_loan_id;
end;
$$;

create or replace function public.library_return(
  p_copy_id uuid,
  p_return_date date,
  p_fine_paise integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_loan public.library_loans;
  v_accrued integer;
  v_delta integer;
begin
  if not public.has_role('librarian') then
    raise exception 'FORBIDDEN: only the librarian may take a book back';
  end if;

  select * into v_loan
  from public.library_loans
  where copy_id = p_copy_id and status = 'active'
  for update;

  -- A copy scanned with no loan behind it is a puzzle for the librarian, not a
  -- reason to quietly flip the copy to available.
  if not found then raise exception 'LOAN_NOT_FOUND'; end if;

  select coalesce(sum(amount_paise), 0) into v_accrued
  from public.library_fine_ledger
  where loan_id = v_loan.id and entry_type = 'accrual' and reason_code = 'overdue_fine';

  v_delta := coalesce(p_fine_paise, 0) - v_accrued;

  if v_delta > 0 then
    insert into public.library_fine_ledger (
      member_id, loan_id, entry_type, amount_paise, reason_code, accrual_through_date, created_by
    ) values (
      v_loan.member_id, v_loan.id, 'accrual', v_delta, 'overdue_fine', p_return_date, (select auth.uid())
    )
    -- Already charged for that day by the nightly sweep. Not an error.
    on conflict do nothing;
  elsif v_delta < 0 then
    -- Rare: the cap was lowered after the sweep had charged past it. Correct
    -- downwards with an adjustment rather than by touching the accrual rows.
    insert into public.library_fine_ledger (
      member_id, loan_id, entry_type, amount_paise, reason_code, reason_note, created_by
    ) values (
      v_loan.member_id, v_loan.id, 'adjustment', v_delta, 'admin_correction',
      'Accrued fine exceeded the cap in force at return', (select auth.uid())
    );
  end if;

  update public.library_loans
  set status = 'returned', returned_at = now(), returned_by = (select auth.uid()), updated_at = now()
  where id = v_loan.id;

  update public.library_copies
  set status = 'available', updated_at = now()
  where id = p_copy_id;

  return jsonb_build_object(
    'loan_id', v_loan.id,
    'member_id', v_loan.member_id,
    'fine_paise', coalesce(p_fine_paise, 0),
    'charged_paise', greatest(v_delta, 0),
    'balance_paise', public.library_member_balance(v_loan.member_id)
  );
end;
$$;

revoke all on function public.library_issue(uuid, uuid, date, jsonb) from anon;
revoke all on function public.library_return(uuid, date, integer) from anon;
grant execute on function public.library_issue(uuid, uuid, date, jsonb) to authenticated;
grant execute on function public.library_return(uuid, date, integer) to authenticated;

-- ─── Declaring a copy lost ─────────────────────────────────────────────────
-- Either the borrower lost it or stock verification could not find it. Both
-- end with the copy out of circulation; only the first produces a bill. Same
-- transaction rule as issue/return: the charge and the status change land
-- together or not at all.

create or replace function public.library_mark_lost(
  p_copy_id uuid,
  p_declared_on date,
  p_overdue_fine_paise integer,
  p_replacement_paise integer,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_loan public.library_loans;
  v_status text;
  v_price integer;
  v_accrued integer;
  v_delta integer;
  v_fee integer;
  v_member uuid;
begin
  if not public.has_role('librarian') then
    raise exception 'FORBIDDEN: only the librarian may declare a copy lost';
  end if;

  select status, price_paise into v_status, v_price
  from public.library_copies where id = p_copy_id and deleted_at is null for update;

  if not found then raise exception 'COPY_NOT_FOUND'; end if;
  if v_status = 'lost' then raise exception 'ALREADY_LOST'; end if;

  -- The librarian's figure wins over the recorded purchase price; a 2011
  -- edition is not replaced at its 2011 price.
  v_price := coalesce(p_replacement_paise, v_price, 0);

  select * into v_loan
  from public.library_loans where copy_id = p_copy_id and status = 'active' for update;

  if found then
    v_member := v_loan.member_id;

    -- Stop the overdue clock at the declaration date.
    select coalesce(sum(amount_paise), 0) into v_accrued
    from public.library_fine_ledger
    where loan_id = v_loan.id and entry_type = 'accrual' and reason_code = 'overdue_fine';

    v_delta := coalesce(p_overdue_fine_paise, 0) - v_accrued;
    if v_delta > 0 then
      insert into public.library_fine_ledger (
        member_id, loan_id, entry_type, amount_paise, reason_code, accrual_through_date, created_by
      ) values (
        v_member, v_loan.id, 'accrual', v_delta, 'overdue_fine', p_declared_on, (select auth.uid())
      ) on conflict do nothing;
    end if;

    if v_price > 0 then
      insert into public.library_fine_ledger (
        member_id, loan_id, entry_type, amount_paise, reason_code, reason_note, created_by
      ) values (
        v_member, v_loan.id, 'accrual', v_price, 'lost_replacement', p_note, (select auth.uid())
      );
    end if;

    select coalesce(lost_processing_fee_paise, 0) into v_fee from public.library_settings limit 1;
    if coalesce(v_fee, 0) > 0 then
      insert into public.library_fine_ledger (
        member_id, loan_id, entry_type, amount_paise, reason_code, created_by
      ) values (
        v_member, v_loan.id, 'accrual', v_fee, 'processing_fee', (select auth.uid())
      );
    end if;

    update public.library_loans
    set status = 'lost', updated_at = now()
    where id = v_loan.id;
  end if;

  update public.library_copies
  set status = 'lost', notes = coalesce(p_note, notes), updated_at = now()
  where id = p_copy_id;

  return jsonb_build_object(
    'member_id', v_member,
    'charged_paise', case when v_member is null then 0 else greatest(v_delta, 0) + v_price + coalesce(v_fee, 0) end,
    'balance_paise', case when v_member is null then 0 else public.library_member_balance(v_member) end
  );
end;
$$;

revoke all on function public.library_mark_lost(uuid, date, integer, integer, text) from anon;
grant execute on function public.library_mark_lost(uuid, date, integer, integer, text) to authenticated;

-- ─── Nightly accrual ───────────────────────────────────────────────────────
-- The sweep computes each fine in TypeScript (one implementation, shared with
-- the desk) and hands the rows here. `on conflict do nothing` is what makes a
-- re-run — or the hourly schedule this deployment uses — charge once: the
-- partial unique index on (loan_id, accrual_through_date) is the arbiter.

create or replace function public.library_record_accruals(p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  insert into public.library_fine_ledger (
    member_id, loan_id, entry_type, amount_paise, reason_code, accrual_through_date, created_by
  )
  select
    (r->>'member_id')::uuid,
    (r->>'loan_id')::uuid,
    'accrual',
    (r->>'amount_paise')::integer,
    'overdue_fine',
    (r->>'accrual_through_date')::date,
    -- Null created_by is the signature of the sweep, as opposed to a human at
    -- the desk.
    null
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
  on conflict do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- The sweep runs with the service role from the api-worker cron. No browser
-- session may reach it.
revoke all on function public.library_record_accruals(jsonb) from anon, authenticated;
grant execute on function public.library_record_accruals(jsonb) to service_role;
