-- ============================================================================
-- CampusDex — Stock-take, clearance and the desk report (193)
-- ----------------------------------------------------------------------------
-- Three end-of-term jobs that all read the same circulation data phases 1–6
-- already write, so nothing here duplicates state:
--
--   * stock-take — the librarian walks the shelves scanning; a copy the shelf
--     should hold and nobody scanned is missing. The session is a row so an
--     audit can be paused overnight and resumed, which is how it actually
--     happens across a two-day count.
--   * clearance — a no-dues record. It records a DECISION at a moment, not a
--     live status: a certificate that silently un-issues itself when the
--     student borrows again is worthless to the office holding it.
--   * report summary — one round trip for the whole dashboard, aggregated in
--     SQL rather than by pulling every loan into the app.
-- ============================================================================

-- ─── 1. Stock-take ─────────────────────────────────────────────────────────

create table if not exists public.library_stock_takes (
  id uuid primary key default gen_random_uuid(),
  started_by uuid not null references public.profiles(id) on delete restrict,
  started_at timestamptz not null default now(),
  closed_at timestamptz,
  -- Null audits everything. A prefix ('A-', 'REF') counts one range of shelves,
  -- which is the only way a single person finishes in an afternoon.
  shelf_prefix text,
  note text
);

-- One open audit at a time. Two overlapping counts produce two disagreeing
-- missing-lists and neither can be trusted.
create unique index if not exists library_stock_takes_one_open_idx
  on public.library_stock_takes((closed_at is null)) where closed_at is null;

create table if not exists public.library_stock_scans (
  id uuid primary key default gen_random_uuid(),
  stock_take_id uuid not null references public.library_stock_takes(id) on delete cascade,
  copy_id uuid not null references public.library_copies(id) on delete cascade,
  scanned_at timestamptz not null default now(),
  scanned_by uuid references public.profiles(id) on delete set null
);

-- Scanning the same book twice is normal — a shelf gets re-walked. It must
-- count once, and it must not error at the scanner.
create unique index if not exists library_stock_scans_once_idx
  on public.library_stock_scans(stock_take_id, copy_id);

alter table public.library_stock_takes enable row level security;
alter table public.library_stock_scans enable row level security;

drop policy if exists "Staff manage stock takes" on public.library_stock_takes;
create policy "Staff manage stock takes"
  on public.library_stock_takes for all
  using (public.is_library_staff())
  with check (public.is_library_staff());

drop policy if exists "Staff manage stock scans" on public.library_stock_scans;
create policy "Staff manage stock scans"
  on public.library_stock_scans for all
  using (public.is_library_staff())
  with check (public.is_library_staff());

-- ─── 2. Clearance ──────────────────────────────────────────────────────────

create table if not exists public.library_clearances (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.library_member_profiles(id) on delete restrict,
  cleared_by uuid not null references public.profiles(id) on delete restrict,
  cleared_on date not null default (now() at time zone 'Asia/Kolkata')::date,
  -- What was true when the certificate was signed. Kept verbatim: if a dispute
  -- surfaces two years later, "the ledger said zero that day" is the answer,
  -- and re-deriving it from a ledger that has moved on cannot give it.
  loans_outstanding integer not null default 0,
  balance_paise integer not null default 0,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists library_clearances_member_idx
  on public.library_clearances(member_id, cleared_on desc);

alter table public.library_clearances enable row level security;

drop policy if exists "Clearances visible to staff and owner" on public.library_clearances;
create policy "Clearances visible to staff and owner"
  on public.library_clearances for select
  using (
    public.is_library_staff()
    or member_id in (
      select id from public.library_member_profiles where user_id = (select auth.uid())
    )
  );

-- Insert only, and only by the librarian. There is deliberately no update or
-- delete policy: a clearance certificate that can be edited afterwards is not
-- evidence of anything.
drop policy if exists "Librarian issues clearances" on public.library_clearances;
create policy "Librarian issues clearances"
  on public.library_clearances for insert
  with check (public.has_role('librarian'));

-- ─── 3. Cancelling a hold ──────────────────────────────────────────────────
-- Cancelling a 'ready' hold has to release the copy it is sitting on, and
-- library_promote_next is service_role-only for good reason — a student must
-- not be able to reassign copies. So the authorisation lives INSIDE this
-- function: it checks the caller owns the hold (or is the librarian) and then
-- promotes as the definer. Cancel and release are one transaction, so a
-- cancelled hold can never leave a copy stranded on the hold shelf.

create or replace function public.library_cancel_reservation(
  p_reservation_id uuid,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_res public.library_reservations;
  v_owner uuid;
begin
  select * into v_res
  from public.library_reservations
  where id = p_reservation_id
  for update;

  if not found then raise exception 'RESERVATION_NOT_FOUND'; end if;
  if v_res.status not in ('pending', 'ready') then raise exception 'RESERVATION_NOT_ACTIVE'; end if;

  select user_id into v_owner
  from public.library_member_profiles where id = v_res.member_id;

  if not public.has_role('librarian') and v_owner is distinct from (select auth.uid()) then
    raise exception 'FORBIDDEN: that is not your hold';
  end if;

  update public.library_reservations
  set status = 'cancelled', cancelled_reason = p_reason, updated_at = now()
  where id = p_reservation_id;

  if v_res.held_copy_id is not null then
    perform public.library_promote_next(v_res.held_copy_id, v_res.book_id);
  end if;

  return true;
end;
$$;

revoke execute on function public.library_cancel_reservation(uuid, text) from public, anon;
grant execute on function public.library_cancel_reservation(uuid, text) to authenticated;

-- ─── 4. Report summary ─────────────────────────────────────────────────────
-- Everything the reports tab shows, in one call. Aggregating here rather than
-- in the app is the difference between one round trip and pulling a term's
-- loans over the wire to count them.

create or replace function public.library_report_summary(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_result jsonb;
begin
  if not public.is_library_staff() then
    raise exception 'FORBIDDEN: reports are staff only';
  end if;

  select jsonb_build_object(
    'from', p_from,
    'to', p_to,

    -- Stock, as of now. Soft-deleted copies are not stock.
    'stock', (
      select jsonb_build_object(
        'titles', (select count(*) from public.library_books where deleted_at is null),
        'copies', count(*),
        'available', count(*) filter (where status = 'available'),
        'issued', count(*) filter (where status = 'issued'),
        'on_hold', count(*) filter (where status = 'reserved_hold'),
        'lost', count(*) filter (where status = 'lost'),
        'damaged', count(*) filter (where status = 'damaged')
      )
      from public.library_copies where deleted_at is null
    ),

    -- Circulation within the window, plus what is late RIGHT NOW: an overdue
    -- count for a past window would be a historical curiosity, the desk needs
    -- the books that are late today.
    'circulation', (
      select jsonb_build_object(
        'issued', count(*) filter (where issued_at::date between p_from and p_to),
        'returned', count(*) filter (where returned_at::date between p_from and p_to),
        'renewed', count(*) filter (where last_renewed_at::date between p_from and p_to),
        'active_now', count(*) filter (where status = 'active'),
        'overdue_now', count(*) filter (where status = 'active' and due_date < v_today)
      )
      from public.library_loans
    ),

    'members', (
      select jsonb_build_object(
        'total', count(*),
        'active', count(*) filter (where status = 'active'),
        'suspended', count(*) filter (where status = 'suspended'),
        -- Someone who borrowed in the window. The number the principal asks for.
        'borrowed_in_window', (
          select count(distinct member_id) from public.library_loans
          where issued_at::date between p_from and p_to
        )
      )
      from public.library_member_profiles
    ),

    -- Money, by sign and type. Accruals are positive, everything that reduces
    -- a balance is negative, so the collected/waived figures are negated back
    -- to the amounts a human would write on a receipt.
    'fines', (
      select jsonb_build_object(
        'charged_paise', coalesce(sum(amount_paise) filter (where entry_type = 'accrual'), 0),
        'collected_paise', coalesce(-sum(amount_paise) filter (where entry_type = 'payment'), 0),
        'waived_paise', coalesce(-sum(amount_paise) filter (where entry_type = 'waiver'), 0),
        'outstanding_paise', (
          -- Live balance across everyone, reversals and their targets dropped,
          -- matching library_member_balance exactly.
          select coalesce(sum(l.amount_paise), 0)
          from public.library_fine_ledger l
          where l.entry_type <> 'reversal'
            and not exists (
              select 1 from public.library_fine_ledger r where r.reverses_entry_id = l.id
            )
        )
      )
      from public.library_fine_ledger
      where created_at::date between p_from and p_to
    ),

    'top_titles', (
      select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select b.id, b.title, b.authors, count(*) as issues
        from public.library_loans l
        join public.library_books b on b.id = l.book_id
        where l.issued_at::date between p_from and p_to
        group by b.id, b.title, b.authors
        order by count(*) desc, b.title
        limit 10
      ) t
    ),

    'reservations', (
      select jsonb_build_object(
        'placed', count(*) filter (where reserved_at::date between p_from and p_to),
        'pending_now', count(*) filter (where status = 'pending'),
        'awaiting_pickup', count(*) filter (where status = 'ready'),
        'expired', count(*) filter (where status = 'expired' and updated_at::date between p_from and p_to)
      )
      from public.library_reservations
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke execute on function public.library_report_summary(date, date) from public, anon;
grant execute on function public.library_report_summary(date, date) to authenticated;
