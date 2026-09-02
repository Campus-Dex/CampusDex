-- ============================================================================
-- CampusDex — Locking down the library functions (190)
-- ----------------------------------------------------------------------------
-- 187/189 tried to restrict their functions with `revoke all ... from anon`.
-- That is not enough, and the database linter caught it: Postgres grants
-- EXECUTE to PUBLIC on every new function, and anon/authenticated inherit it.
-- Revoking from `anon` leaves the PUBLIC grant sitting there, so every one of
-- these was reachable at /rest/v1/rpc/<name> by a signed-out visitor.
--
-- Most were saved by their own `has_role('librarian')` check, which an anon
-- caller fails. Two were not:
--
--   • library_record_accruals — SECURITY DEFINER, no role check by design
--     (the cron runs as service_role). Anyone could have posted fine accruals
--     against any member. This is the one that mattered.
--   • library_member_balance — SECURITY DEFINER, no role check, so anyone
--     holding a member UUID could read what that person owes.
--
-- The fix is `revoke ... from public` plus an explicit grant to the role that
-- should have it, and a caller check inside the balance function.
-- ============================================================================

-- ─── 1. Take away the default PUBLIC grant ─────────────────────────────────

revoke execute on function public.library_next_accession(integer) from public, anon;
revoke execute on function public.library_member_balance(uuid) from public, anon;
revoke execute on function public.library_issue(uuid, uuid, date, jsonb) from public, anon;
revoke execute on function public.library_return(uuid, date, integer) from public, anon;
revoke execute on function public.library_mark_lost(uuid, date, integer, integer, text) from public, anon;
revoke execute on function public.library_record_accruals(jsonb) from public, anon, authenticated;

-- Trigger functions. They are fired by the table, never called directly, so
-- nobody needs EXECUTE on them at all.
revoke execute on function public.library_fill_receipt_no() from public, anon, authenticated;
revoke execute on function public.library_ledger_is_append_only() from public, anon, authenticated;

-- ─── 2. Grant back, explicitly ─────────────────────────────────────────────
-- Signed-in users only. The librarian check inside each function still decides
-- what actually happens.

grant execute on function public.library_next_accession(integer) to authenticated;
grant execute on function public.library_member_balance(uuid) to authenticated;
grant execute on function public.library_issue(uuid, uuid, date, jsonb) to authenticated;
grant execute on function public.library_return(uuid, date, integer) to authenticated;
grant execute on function public.library_mark_lost(uuid, date, integer, integer, text) to authenticated;

-- The nightly sweep and nothing else.
grant execute on function public.library_record_accruals(jsonb) to service_role;

-- ─── 3. A caller check on the balance ──────────────────────────────────────
-- Defence in depth: even signed in, you may read your own dues or — if you
-- work the desk — anyone's. The body is unchanged; a reversal cancels its
-- target, so both rows drop out of the sum.

create or replace function public.library_member_balance(p_member_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_total integer;
begin
  if not (
    public.is_library_staff()
    or exists (
      select 1 from public.library_member_profiles
      where id = p_member_id and user_id = (select auth.uid())
    )
  ) then
    raise exception 'FORBIDDEN: that is not your library account';
  end if;

  select coalesce(sum(l.amount_paise), 0)::int into v_total
  from public.library_fine_ledger l
  where l.member_id = p_member_id
    and l.entry_type <> 'reversal'
    and l.id not in (
      select reverses_entry_id from public.library_fine_ledger
      where reverses_entry_id is not null
    );

  return v_total;
end;
$$;

-- CREATE OR REPLACE resets the ACL to the default, so re-apply it.
revoke execute on function public.library_member_balance(uuid) from public, anon;
grant execute on function public.library_member_balance(uuid) to authenticated;

-- ─── 4. Pin the trigger function's search_path ─────────────────────────────
-- The other seven library functions set it; this one was missed, which the
-- linter reports as function_search_path_mutable.

create or replace function public.library_ledger_is_append_only()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'library_fine_ledger is append-only: correct a mistake with a reversal row';
end;
$$;

revoke execute on function public.library_ledger_is_append_only() from public, anon, authenticated;
