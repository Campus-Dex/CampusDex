-- 1. events UPDATE policy
DROP POLICY IF EXISTS "Organizers can update own events" ON public.events;
CREATE POLICY "Organizers can update own events" ON public.events FOR UPDATE USING (
  (SELECT auth.uid()) = organizer_id 
  OR EXISTS (
    SELECT 1 FROM public.event_volunteers 
    WHERE event_id = id AND user_id = (SELECT auth.uid()) AND status = 'approved' AND role = 'coordinator'
  )
  OR public.has_role('admin')
);

-- 2. event_volunteers INSERT/UPDATE policies
DROP POLICY IF EXISTS "Organizers can insert event volunteers" ON public.event_volunteers;
CREATE POLICY "Organizers can insert event volunteers" ON public.event_volunteers FOR INSERT WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.events
    WHERE events.id = event_id
    AND (
      events.organizer_id = auth.uid() 
      OR EXISTS (
        SELECT 1 FROM public.event_volunteers 
        WHERE event_id = events.id AND user_id = auth.uid() AND status = 'approved' AND role = 'coordinator'
      )
      OR has_role('admin')
    )
  )
);

DROP POLICY IF EXISTS "Organizers manage volunteers" ON public.event_volunteers;
CREATE POLICY "Organizers manage volunteers" ON public.event_volunteers FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.events WHERE id = event_id AND organizer_id = (SELECT auth.uid()))
  OR EXISTS (
    SELECT 1 FROM public.event_volunteers 
    WHERE event_id = event_volunteers.event_id AND user_id = (SELECT auth.uid()) AND status = 'approved' AND role = 'coordinator'
  )
  OR public.has_role('admin')
);

-- 3. event_schedule INSERT/UPDATE/DELETE policies
DROP POLICY IF EXISTS "Organizers can manage schedule" ON public.event_schedule;
CREATE POLICY "Organizers can manage schedule" ON public.event_schedule FOR INSERT WITH CHECK (
  public.has_role('admin') OR
  EXISTS (SELECT 1 FROM public.events WHERE id = event_id AND organizer_id = auth.uid()) OR
  EXISTS (
    SELECT 1 FROM public.event_volunteers 
    WHERE event_id = event_schedule.event_id AND user_id = auth.uid() AND status = 'approved' AND role = 'coordinator'
  )
);

DROP POLICY IF EXISTS "Organizers can update schedule" ON public.event_schedule;
CREATE POLICY "Organizers can update schedule" ON public.event_schedule FOR UPDATE USING (
  public.has_role('admin') OR
  EXISTS (SELECT 1 FROM public.events WHERE id = event_id AND organizer_id = auth.uid()) OR
  EXISTS (
    SELECT 1 FROM public.event_volunteers 
    WHERE event_id = event_schedule.event_id AND user_id = auth.uid() AND status = 'approved' AND role = 'coordinator'
  )
);

DROP POLICY IF EXISTS "Organizers can delete schedule" ON public.event_schedule;
CREATE POLICY "Organizers can delete schedule" ON public.event_schedule FOR DELETE USING (
  public.has_role('admin') OR
  EXISTS (SELECT 1 FROM public.events WHERE id = event_id AND organizer_id = auth.uid()) OR
  EXISTS (
    SELECT 1 FROM public.event_volunteers 
    WHERE event_id = event_schedule.event_id AND user_id = auth.uid() AND status = 'approved' AND role = 'coordinator'
  )
);

-- 4. event_winners policies
DROP POLICY IF EXISTS "Organizers and Admins can manage winners" ON public.event_winners;
CREATE POLICY "Organizers and Admins can manage winners" ON public.event_winners FOR ALL USING (
  public.has_role('admin') OR
  auth.uid() IN (SELECT organizer_id FROM public.events WHERE id = event_id) OR
  EXISTS (
    SELECT 1 FROM public.event_volunteers 
    WHERE event_id = event_winners.event_id AND user_id = auth.uid() AND status = 'approved' AND role = 'coordinator'
  )
);

-- 5. certificates policies
DROP POLICY IF EXISTS "Organizers issue certificates" ON public.certificates;
CREATE POLICY "Organizers issue certificates" ON public.certificates FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.events WHERE id = event_id AND organizer_id = (SELECT auth.uid())) 
  OR EXISTS (
    SELECT 1 FROM public.event_volunteers 
    WHERE event_id = public.certificates.event_id AND user_id = (SELECT auth.uid()) AND status = 'approved' AND role = 'coordinator'
  )
  OR public.has_role('admin')
);
