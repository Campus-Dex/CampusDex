-- Add INSERT policy for notifications
DROP POLICY IF EXISTS "Auth users can insert notifications" ON public.notifications;
CREATE POLICY "Auth users can insert notifications" ON public.notifications FOR INSERT TO authenticated WITH CHECK (true);
