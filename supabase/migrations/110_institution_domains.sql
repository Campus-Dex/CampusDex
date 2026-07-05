-- ============================================================================
-- CampusDex — Institution Domains + Public Resolver (104)
-- ----------------------------------------------------------------------------
-- Powers the domain-gated login/onboarding portal. A visitor types their
-- college's domain/handle; we resolve it to an institution BEFORE authentication
-- so the portal can brand the "college space" and scope signup to that tenant.
--
-- `resolve_institution` is SECURITY DEFINER and granted to anon so it can run
-- pre-login. It returns ONLY public, non-sensitive institution branding — never
-- rows behind RLS.
-- ============================================================================

-- A stable, human-typable handle for a college (e.g. 'giet', 'amitynoida',
-- or an email domain like 'gtbit.ac.in'). Unique, case-insensitive.
ALTER TABLE app.institutions ADD COLUMN IF NOT EXISTS domain text;
CREATE UNIQUE INDEX IF NOT EXISTS idx_institutions_domain
  ON app.institutions (lower(domain)) WHERE domain IS NOT NULL;

-- Normalise user input: lowercase, trim, strip scheme / www / path.
CREATE OR REPLACE FUNCTION app.normalize_domain(p_domain text)
RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT regexp_replace(
           regexp_replace(
             regexp_replace(lower(btrim(coalesce(p_domain, ''))), '^https?://', ''),
             '^www\.', ''),
           '/.*$', '');
$$;

-- Resolve a typed domain/handle to its institution. Falls back to the
-- institution code or the organization slug so a freshly-provisioned tenant is
-- reachable even before an explicit domain is set.
CREATE OR REPLACE FUNCTION app.resolve_institution(p_domain text)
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
  WITH norm AS (SELECT app.normalize_domain(p_domain) AS d)
  SELECT i.id, i.name, i.code, i.logo_url, i.status,
         o.id, o.name, o.slug
  FROM app.institutions i
  JOIN app.organizations o ON o.id = i.organization_id
  CROSS JOIN norm
  WHERE i.status = 'active'
    AND o.status = 'active'
    AND (
      lower(i.domain) = norm.d
      OR lower(i.code) = norm.d
      OR lower(o.slug) = norm.d
    )
  ORDER BY (lower(i.domain) = norm.d) DESC   -- prefer an exact domain match
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION app.normalize_domain(text)  TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION app.resolve_institution(text) TO anon, authenticated, service_role;

-- Convenience for admins/bootstrap: set/point a domain at an institution.
CREATE OR REPLACE FUNCTION app.set_institution_domain(p_institution uuid, p_domain text)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = app, public AS $$
  UPDATE app.institutions
     SET domain = app.normalize_domain(p_domain)
   WHERE id = p_institution;
$$;
