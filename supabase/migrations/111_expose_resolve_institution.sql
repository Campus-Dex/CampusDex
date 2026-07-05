-- ============================================================================
-- CampusDex — Expose resolve_institution in public schema
-- ----------------------------------------------------------------------------
-- Exposes resolve_institution to the PostgREST public API so it can be called
-- by the client-side pre-auth portal (since 'app' schema is not exposed in the API).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.resolve_institution(p_domain text)
RETURNS TABLE (
  id              uuid,
  name            text,
  code            text,
  logo_url        text,
  status          app.tenant_status,
  organization_id uuid,
  org_name        text,
  org_slug        text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT * FROM app.resolve_institution(p_domain);
$$;

GRANT EXECUTE ON FUNCTION public.resolve_institution(text) TO anon, authenticated, service_role;
