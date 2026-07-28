-- ============================================================================
-- CampusDex — Activity Logs (140)
-- ----------------------------------------------------------------------------
-- Comprehensive activity logging for admin dashboard visibility.
-- Tracks every meaningful user action: posts, events, clubs, XP/CC, profile
-- changes, admin actions, certificates, etc.
-- ============================================================================

-- 1. Activity Logs table
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata jsonb DEFAULT '{}'::jsonb,
  description text NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- Index for fast recent-logs queries
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON public.activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON public.activity_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_entity_type ON public.activity_logs (entity_type);
CREATE INDEX IF NOT EXISTS idx_activity_logs_action ON public.activity_logs (action);

-- 2. RLS
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Admins and superadmins can read all logs
CREATE POLICY "Admins can view all activity logs"
  ON public.activity_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
      AND role IN ('admin', 'superadmin')
    )
  );

-- Authenticated users can insert logs (server actions insert on behalf of users)
CREATE POLICY "Authenticated users can insert activity logs"
  ON public.activity_logs FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');
