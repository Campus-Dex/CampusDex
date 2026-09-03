-- ============================================================================
-- CampusDex — Library reservations (191)
-- ----------------------------------------------------------------------------
-- A hold queue at the BOOK level, not the copy level: a student wants "48 Laws
-- of Power", not accession IPO9814, and any copy coming back satisfies them.
--
-- Queue position is DERIVED — count the pending reservations for the same book
-- placed earlier — and never stored. A stored position has to be renumbered
-- every time somebody cancels, and the renumbering is where the bugs live.
--
-- The handoff on return is the part that matters: a returned copy that
-- somebody is waiting for goes to 'reserved_hold' rather than back on the
-- shelf, so the next person in line actually gets it instead of whoever walks
-- in first.
-- ============================================================================

create table if not exists public.library_reservations (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.library_books(id) on delete cascade,
  member_id uuid not null references public.library_member_profiles(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending', 'ready', 'fulfilled', 'cancelled', 'expired')),
  reserved_at timestamptz not null default now(),
  -- Set when the hold becomes collectable: this is the copy being held.
  held_copy_id uuid references public.library_copies(id) on delete set null,
  ready_at timestamptz,
  -- ready_at + the member category's hold window, rolled past closure days so
  -- a hold never expires on a day the library was shut.
  expires_at timestamptz,
  fulfilled_loan_id uuid references public.library_loans(id) on delete set null,
  cancelled_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One live hold per person per book. Without this, refreshing the reserve
-- button puts somebody in the queue three times.
create unique index if not exists library_reservations_one_live_idx
  on public.library_reservations(book_id, member_id)
  where status in ('pending', 'ready');

create index if not exists library_reservations_queue_idx
  on public.library_reservations(book_id, status, reserved_at);
create index if not exists library_reservations_member_idx
  on public.library_reservations(member_id, status);
create index if not exists library_reservations_expiry_idx
  on public.library_reservations(status, expires_at);

-- Closes the loop the other way: which hold produced this loan.
alter table public.library_loans
  add column if not exists fulfilled_reservation_id uuid
  references public.library_reservations(id) on delete set null;

alter table public.library_reservations enable row level security;

drop policy if exists "Members view own reservations" on public.library_reservations;
create policy "Members view own reservations"
  on public.library_reservations for select
  using (
    public.is_library_staff()
    or member_id in (
      select id from public.library_member_profiles where user_id = (select auth.uid())
    )
  );

-- A member places their own hold. The WITH CHECK is what stops someone
-- queueing under another person's card.
drop policy if exists "Members place own reservations" on public.library_reservations;
create policy "Members place own reservations"
  on public.library_reservations for insert
  with check (
    member_id in (
      select id from public.library_member_profiles
      where user_id = (select auth.uid()) and status = 'active'
    )
  );

-- Cancelling is an update; the same ownership test applies, and the librarian
-- can cancel anything.
drop policy if exists "Members cancel own reservations" on public.library_reservations;
create policy "Members cancel own reservations"
  on public.library_reservations for update
  using (
    public.has_role('librarian')
    or member_id in (
      select id from public.library_member_profiles where user_id = (select auth.uid())
    )
  )
  with check (
    public.has_role('librarian')
    or member_id in (
      select id from public.library_member_profiles where user_id = (select auth.uid())
    )
  );

-- ─── Hold expiry, closure-aware ────────────────────────────────────────────

create or replace function public.library_hold_expiry(p_from timestamptz, p_hours integer)
returns timestamptz
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_at timestamptz := p_from + make_interval(hours => greatest(coalesce(p_hours, 48), 1));
begin
  -- A 48-hour hold that lands on a day the library is shut gives the student
  -- no chance to collect, so push it to the next open day.
  while exists (
    select 1 from public.library_closures
    where closure_date = (v_at at time zone 'Asia/Kolkata')::date
  ) loop
    v_at := v_at + interval '1 day';
  end loop;
  return v_at;
end;
$$;

revoke execute on function public.library_hold_expiry(timestamptz, integer) from public, anon;
grant execute on function public.library_hold_expiry(timestamptz, integer) to authenticated, service_role;

-- ─── Promotion ─────────────────────────────────────────────────────────────
-- Shared by the return path and the hourly expiry sweep: give this copy to the
-- next person in line, or put it back on the shelf if nobody is waiting.
-- Returns the reservation promoted, or null.

create or replace function public.library_promote_next(p_copy_id uuid, p_book_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_res_id uuid;
  v_member uuid;
  v_hours integer;
  v_expires timestamptz;
  v_title text;
begin
  select r.id, r.member_id, cr.reservation_hold_hours
    into v_res_id, v_member, v_hours
  from public.library_reservations r
  join public.library_member_profiles m on m.id = r.member_id
  left join public.library_circulation_rules cr on cr.member_category = m.member_category
  where r.book_id = p_book_id
    and r.status = 'pending'
    and m.status = 'active'
  order by r.reserved_at
  limit 1;

  if v_res_id is null then
    -- Nobody waiting: back on the shelf.
    update public.library_copies
    set status = 'available', updated_at = now()
    where id = p_copy_id;
    return null;
  end if;

  v_expires := public.library_hold_expiry(now(), coalesce(v_hours, 48));

  update public.library_copies
  set status = 'reserved_hold', updated_at = now()
  where id = p_copy_id;

  update public.library_reservations
  set status = 'ready', held_copy_id = p_copy_id, ready_at = now(),
      expires_at = v_expires, updated_at = now()
  where id = v_res_id;

  select title into v_title from public.library_books where id = p_book_id;

  insert into public.notifications (user_id, type, title, message, link)
  select m.user_id, 'library',
         'Book ready for pickup',
         '"' || coalesce(v_title, 'Your book') || '" is ready. Collect it by ' ||
           to_char(v_expires at time zone 'Asia/Kolkata', 'DD Mon, HH12:MI AM') || '.',
         '/library'
  from public.library_member_profiles m where m.id = v_member;

  return v_res_id;
end;
$$;

revoke execute on function public.library_promote_next(uuid, uuid) from public, anon, authenticated;
grant execute on function public.library_promote_next(uuid, uuid) to service_role;

-- ─── Issue: honour the hold ────────────────────────────────────────────────
-- Replaces the 189 version. Two additions: a copy on hold may only go to the
-- person it is held for, and taking any copy of a book you are queued for
-- closes your hold as fulfilled.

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
  v_res_id uuid;
begin
  if not public.has_role('librarian') then
    raise exception 'FORBIDDEN: only the librarian may issue a book';
  end if;

  select book_id, status into v_book_id, v_status
  from public.library_copies
  where id = p_copy_id and deleted_at is null
  for update;

  if not found then raise exception 'COPY_NOT_FOUND'; end if;

  if v_status not in ('available', 'reserved_hold') then
    raise exception 'COPY_NOT_AVAILABLE';
  end if;

  -- Held for somebody. Handing it to anyone else defeats the queue.
  if v_status = 'reserved_hold' and not exists (
    select 1 from public.library_reservations
    where held_copy_id = p_copy_id and status = 'ready' and member_id = p_member_id
  ) then
    raise exception 'RESERVED_BY_OTHER';
  end if;

  insert into public.library_loans (copy_id, book_id, member_id, issued_by, due_date, rule_snapshot)
  values (p_copy_id, v_book_id, p_member_id, (select auth.uid()), p_due_date, p_snapshot)
  returning id into v_loan_id;

  -- Walking up and borrowing a different copy of a book you are queued for
  -- counts as the hold being satisfied — it must not leave a stale reservation
  -- behind holding a copy hostage.
  update public.library_reservations
  set status = 'fulfilled', fulfilled_loan_id = v_loan_id, updated_at = now()
  where book_id = v_book_id and member_id = p_member_id and status in ('pending', 'ready')
  returning id into v_res_id;

  if v_res_id is not null then
    update public.library_loans set fulfilled_reservation_id = v_res_id where id = v_loan_id;
  end if;

  update public.library_copies
  set status = 'issued', updated_at = now()
  where id = p_copy_id;

  return v_loan_id;
end;
$$;

-- ─── Return: hand off to the queue ─────────────────────────────────────────
-- Replaces the 189 version. Fine handling is unchanged; the copy now goes to
-- the next person in line instead of straight back to 'available'.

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
  v_promoted uuid;
begin
  if not public.has_role('librarian') then
    raise exception 'FORBIDDEN: only the librarian may take a book back';
  end if;

  select * into v_loan
  from public.library_loans
  where copy_id = p_copy_id and status = 'active'
  for update;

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
    on conflict do nothing;
  elsif v_delta < 0 then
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

  -- Sets the copy to reserved_hold + notifies, or to available if the queue is
  -- empty. Either way the copy status is settled inside this transaction.
  v_promoted := public.library_promote_next(p_copy_id, v_loan.book_id);

  return jsonb_build_object(
    'loan_id', v_loan.id,
    'member_id', v_loan.member_id,
    'fine_paise', coalesce(p_fine_paise, 0),
    'charged_paise', greatest(v_delta, 0),
    'balance_paise', public.library_member_balance(v_loan.member_id),
    'held_for_reservation', v_promoted
  );
end;
$$;

-- ─── Hourly expiry sweep ───────────────────────────────────────────────────
-- A hold nobody collects blocks the copy from everyone. Expire it, pass the
-- copy to the next in line, and only shelve it when the queue runs dry.

create or replace function public.library_expire_reservations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_count integer := 0;
  v_title text;
begin
  for r in
    select id, member_id, book_id, held_copy_id
    from public.library_reservations
    where status = 'ready' and expires_at is not null and expires_at < now()
    order by expires_at
  loop
    update public.library_reservations
    set status = 'expired', updated_at = now()
    where id = r.id;

    select title into v_title from public.library_books where id = r.book_id;

    insert into public.notifications (user_id, type, title, message, link)
    select m.user_id, 'library', 'Hold expired',
           'Your hold on "' || coalesce(v_title, 'a book') || '" has expired.',
           '/library'
    from public.library_member_profiles m where m.id = r.member_id;

    if r.held_copy_id is not null then
      perform public.library_promote_next(r.held_copy_id, r.book_id);
    end if;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke execute on function public.library_expire_reservations() from public, anon, authenticated;
grant execute on function public.library_expire_reservations() to service_role;

-- Keep the re-grants from 190 in force for the two functions replaced above:
-- CREATE OR REPLACE resets a function's ACL to the default PUBLIC grant.
revoke execute on function public.library_issue(uuid, uuid, date, jsonb) from public, anon;
revoke execute on function public.library_return(uuid, date, integer) from public, anon;
grant execute on function public.library_issue(uuid, uuid, date, jsonb) to authenticated;
grant execute on function public.library_return(uuid, date, integer) to authenticated;

-- ─── Notification type ─────────────────────────────────────────────────────
-- notifications.type is text + CHECK, not an enum. Same drop-then-recreate
-- pattern as 184 used for profiles_role_check, so this is idempotent and
-- tolerates the auto-generated constraint name.

do $$
declare con_name text;
begin
  select constraint_name into con_name
  from information_schema.table_constraints
  where table_schema = 'public' and table_name = 'notifications'
    and constraint_name like '%notifications_type_check%'
  limit 1;

  if con_name is not null then
    execute 'alter table public.notifications drop constraint ' || quote_ident(con_name);
  end if;
end $$;

alter table public.notifications
  add constraint notifications_type_check
  check (type in (
    'like', 'comment', 'club_invite', 'club_application', 'event_reminder',
    'announcement', 'certificate', 'gvac_window', 'gvac_preference',
    'gvac_allocation', 'gvac_attendance', 'gvac_resource', 'gvac_certificate',
    'gvac_reminder', 'library'
  ));
