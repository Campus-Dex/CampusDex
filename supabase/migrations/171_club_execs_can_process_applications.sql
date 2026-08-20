-- Club execs (president / vice_president / head) can open the club manage page,
-- but RLS only let clubs.leader_id and admins update club_applications. Approving
-- a member matched 0 rows, which surfaced in the UI as the raw PostgREST error
-- "Cannot coerce the result to a single JSON object".
--
-- One SECURITY DEFINER predicate, shared by both policies, mirroring the app gate.

create or replace function public.manages_club(target_club uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select public.has_role('admin')
      or exists (
        select 1 from public.clubs c
        where c.id = target_club and c.leader_id = auth.uid()
      )
      or exists (
        select 1 from public.club_members cm
        where cm.club_id = target_club
          and cm.user_id = auth.uid()
          and cm.role in ('leader', 'president', 'vice_president', 'head')
      );
$$;

drop policy if exists "Leaders update apps" on public.club_applications;

create policy "Club managers update apps"
  on public.club_applications
  for update
  using (public.manages_club(club_id));

-- The old add-members policy compared cm.club_id to itself (always true), so an
-- officer of any one club could insert members into every other club.
drop policy if exists "Leaders and Admins can add members" on public.club_members;

create policy "Leaders and Admins can add members"
  on public.club_members
  for insert
  to authenticated
  with check (public.manages_club(club_id));
