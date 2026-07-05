-- ============================================================================
-- CampusDex — Expose app schema in PostgREST API (113)
-- ----------------------------------------------------------------------------
-- Exposes the 'app' schema to the PostgREST API exposed schemas list so that
-- the frontend client can perform query operations via `supabase.schema('app')`.
-- ============================================================================

ALTER ROLE authenticator SET pgrst.db_schemas = 'public, graphql_public, app';
NOTIFY pgrst, 'reload schema';
