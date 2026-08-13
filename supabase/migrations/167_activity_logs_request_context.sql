-- ============================================================================
-- CampusDex — Activity Logs request context (167)
-- ----------------------------------------------------------------------------
-- Adds request-level detail to every logged action so the admin audit trail
-- can answer "who, from where, on what device" and not just "who did what".
--
-- Before/after values for updates are stored inside the existing metadata
-- jsonb under the `changes` key, so no column is needed for those.
-- ============================================================================

ALTER TABLE public.activity_logs
  ADD COLUMN IF NOT EXISTS ip_address text,
  ADD COLUMN IF NOT EXISTS user_agent text;

-- Views/reads are far higher volume than mutations. This partial index keeps
-- the admin dashboard's default "mutations only" queries fast without paying
-- for an index over the whole view firehose.
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at_mutations
  ON public.activity_logs (created_at DESC)
  WHERE entity_type <> 'view';
