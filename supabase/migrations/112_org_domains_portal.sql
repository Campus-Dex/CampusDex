-- ============================================================================
-- CampusDex — Organization Domains + College Picker (112)
-- ----------------------------------------------------------------------------
-- The portal is keyed on the ORGANIZATION domain (e.g. gateway.edu.in). The
-- role is derived from the subdomain the visitor types:
--     student.gateway.edu.in   → student portal
--     faculty.gateway.edu.in   → faculty portal
--     org.gateway.edu.in       → organization-admin portal (unlisted)
-- After resolving the organization, the visitor picks one of its colleges
-- (institutions), which scopes their account to that tenant.
--
-- `public.resolve_organization` is the anon-safe wrapper (PostgREST exposes
-- `public`, not `app`) returning the org + its active institutions.
-- ============================================================================

-- Organization-level domain (the part after the role subdomain).
ALTER TABLE app.organizations ADD COLUMN IF NOT EXISTS domain text;
CREATE UNIQUE INDEX IF NOT EXISTS idx_organizations_domain
  ON app.organizations (lower(domain)) WHERE domain IS NOT NULL;

-- Resolve an org by its domain OR slug, with its active institutions inlined.
CREATE OR REPLACE FUNCTION app.resolve_organization(p_domain text)
RETURNS TABLE (
  id           uuid,
  name         text,
  slug         text,
  domain       text,
  logo_url     text,
  institutions jsonb
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  WITH norm AS (SELECT app.normalize_domain(p_domain) AS d)
  SELECT o.id, o.name, o.slug, o.domain, o.logo_url,
         COALESCE(
           jsonb_agg(
             jsonb_build_object('id', i.id, 'name', i.name, 'code', i.code, 'logo_url', i.logo_url)
             ORDER BY i.name
           ) FILTER (WHERE i.id IS NOT NULL),
           '[]'::jsonb
         )
  FROM app.organizations o
  CROSS JOIN norm
  LEFT JOIN app.institutions i
    ON i.organization_id = o.id AND i.status = 'active'
  WHERE o.status = 'active'
    AND (lower(o.domain) = norm.d OR lower(o.slug) = norm.d)
  GROUP BY o.id
  ORDER BY (lower(o.domain) = (SELECT d FROM norm)) DESC
  LIMIT 1;
$$;

-- Public wrapper for the pre-auth portal (app schema is not API-exposed).
CREATE OR REPLACE FUNCTION public.resolve_organization(p_domain text)
RETURNS TABLE (
  id           uuid,
  name         text,
  slug         text,
  domain       text,
  logo_url     text,
  institutions jsonb
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT * FROM app.resolve_organization(p_domain);
$$;

GRANT EXECUTE ON FUNCTION app.resolve_organization(text)    TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_organization(text) TO anon, authenticated, service_role;

-- Admin/bootstrap convenience.
CREATE OR REPLACE FUNCTION app.set_organization_domain(p_org uuid, p_domain text)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = app, public AS $$
  UPDATE app.organizations SET domain = app.normalize_domain(p_domain) WHERE id = p_org;
$$;

-- ----------------------------------------------------------------------------
-- Example seed: Gateway Education with its three colleges. Runs ONLY if a
-- 'gateway' organization already exists (from bootstrap 103); otherwise a no-op.
-- Idempotent.
-- ----------------------------------------------------------------------------
DO $$
DECLARE v_org uuid;
BEGIN
  SELECT id INTO v_org FROM app.organizations WHERE slug = 'gateway';
  IF v_org IS NULL THEN RETURN; END IF;

  UPDATE app.organizations SET domain = 'gateway.edu.in' WHERE id = v_org;

  INSERT INTO app.institutions (organization_id, name, code, type, status) VALUES
    (v_org, 'Gateway College of Pharmacy',                    'GCP',  'other',        'active'),
    (v_org, 'Gateway Institute of Engineering & Technology',   'GIET', 'engineering',  'active'),
    (v_org, 'Gateway College of Architecture and Design',      'GCAD', 'architecture', 'active')
  ON CONFLICT (organization_id, code) DO NOTHING;
END $$;
