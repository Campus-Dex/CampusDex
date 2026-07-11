-- Migration 131: Update event_reports RLS policies to support superadmins and coordinators

-- 1. SELECT Policy
DROP POLICY IF EXISTS "Organizers and admins can view reports" ON public.event_reports;
CREATE POLICY "Organizers and admins can view reports"
    ON public.event_reports FOR SELECT USING (
        public.has_role('admin') OR
        public.has_role('superadmin') OR
        EXISTS (SELECT 1 FROM public.events WHERE id = event_id AND organizer_id = auth.uid()) OR
        EXISTS (
            SELECT 1 FROM public.event_volunteers 
            WHERE event_id = event_reports.event_id AND user_id = auth.uid() AND status = 'approved' AND role = 'coordinator'
        )
    );

-- 2. INSERT Policy
DROP POLICY IF EXISTS "Organizers and admins can generate reports" ON public.event_reports;
CREATE POLICY "Organizers and admins can generate reports"
    ON public.event_reports FOR INSERT WITH CHECK (
        public.has_role('admin') OR
        public.has_role('superadmin') OR
        EXISTS (SELECT 1 FROM public.events WHERE id = event_id AND organizer_id = auth.uid()) OR
        EXISTS (
            SELECT 1 FROM public.event_volunteers 
            WHERE event_id = event_reports.event_id AND user_id = auth.uid() AND status = 'approved' AND role = 'coordinator'
        )
    );

-- 3. UPDATE Policy
DROP POLICY IF EXISTS "Report generators can update reports" ON public.event_reports;
CREATE POLICY "Report generators can update reports"
    ON public.event_reports FOR UPDATE USING (
        generated_by = auth.uid() OR
        public.has_role('admin') OR
        public.has_role('superadmin') OR
        EXISTS (SELECT 1 FROM public.events WHERE id = event_id AND organizer_id = auth.uid()) OR
        EXISTS (
            SELECT 1 FROM public.event_volunteers 
            WHERE event_id = event_reports.event_id AND user_id = auth.uid() AND status = 'approved' AND role = 'coordinator'
        )
    );
