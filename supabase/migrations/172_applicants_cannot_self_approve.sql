-- "Users can update their own apps" had a USING clause but no WITH CHECK, so an
-- applicant could set their own row to status = 'approved'. They never became a
-- member (that insert is gated by public.manages_club), but the request silently
-- disappeared from the club leader's pending queue.
--
-- The policy has to stay: applyToClub() re-applies with an upsert, which needs
-- UPDATE on the applicant's own row. Constrain the resulting status instead.

drop policy if exists "Users can update their own apps" on public.club_applications;

create policy "Applicants can only re-apply"
  on public.club_applications
  for update
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and status = 'pending');
