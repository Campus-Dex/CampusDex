-- ============================================================================
-- CampusDex — Wildcard Subdomain & Multi-Tenant Institution Branding (160)
-- ----------------------------------------------------------------------------
-- Extends app.institutions with slug, location, colors, and dynamic branding.
-- Pre-seeds core institutions (Gateway, DCRUST, IIT Delhi, Demo).
-- Exposes anon-accessible resolvers for wildcard subdomain tenant routing.
-- ============================================================================

-- 1. Extend app.institutions table with multi-tenant branding and metadata
ALTER TABLE app.institutions ADD COLUMN IF NOT EXISTS slug text;
ALTER TABLE app.institutions ADD COLUMN IF NOT EXISTS cover_image text;
ALTER TABLE app.institutions ADD COLUMN IF NOT EXISTS primary_color text DEFAULT '#2563eb';
ALTER TABLE app.institutions ADD COLUMN IF NOT EXISTS secondary_color text DEFAULT '#1d4ed8';
ALTER TABLE app.institutions ADD COLUMN IF NOT EXISTS website text;
ALTER TABLE app.institutions ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE app.institutions ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE app.institutions ADD COLUMN IF NOT EXISTS state text;
ALTER TABLE app.institutions ADD COLUMN IF NOT EXISTS verified boolean DEFAULT true;

-- Unique constraint on slug if not exists
CREATE UNIQUE INDEX IF NOT EXISTS idx_institutions_slug ON app.institutions (lower(slug)) WHERE slug IS NOT NULL;

-- 2. Seed Default Organizations & Institutions (Idempotent)
DO $$
DECLARE
  v_ge_org uuid;
  v_dcrust_org uuid;
  v_iitd_org uuid;
  v_demo_org uuid;
BEGIN
  -- A. Gateway Education (ge)
  INSERT INTO app.organizations (name, slug, website, email, status)
  VALUES ('Gateway Education', 'ge', 'https://gateway.edu.in', 'contact@gateway.edu.in', 'active')
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_ge_org;

  INSERT INTO app.institutions (
    organization_id, name, code, slug, type, logo_url, primary_color, secondary_color, website, email, phone, city, state, verified, status
  ) VALUES (
    v_ge_org,
    'Gateway Education',
    'GE',
    'ge',
    'engineering',
    'https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=200&q=80',
    '#2563eb',
    '#1d4ed8',
    'https://gateway.edu.in',
    'info@gateway.edu.in',
    '+91-9654123456',
    'Sonipat',
    'Haryana',
    true,
    'active'
  )
  ON CONFLICT (organization_id, code) DO UPDATE SET
    slug = EXCLUDED.slug,
    primary_color = EXCLUDED.primary_color,
    secondary_color = EXCLUDED.secondary_color,
    city = EXCLUDED.city,
    state = EXCLUDED.state,
    verified = EXCLUDED.verified;

  -- B. DCRUST (dcrust)
  INSERT INTO app.organizations (name, slug, website, email, status)
  VALUES ('Deenbandhu Chhotu Ram University of Science and Technology', 'dcrust', 'https://dcrustm.ac.in', 'admin@dcrustm.ac.in', 'active')
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_dcrust_org;

  INSERT INTO app.institutions (
    organization_id, name, code, slug, type, logo_url, primary_color, secondary_color, website, email, phone, city, state, verified, status
  ) VALUES (
    v_dcrust_org,
    'DCRUST Murthal',
    'DCRUST',
    'dcrust',
    'university',
    'https://images.unsplash.com/photo-1592280771190-3e2e4d571952?auto=format&fit=crop&w=200&q=80',
    '#059669',
    '#047857',
    'https://dcrustm.ac.in',
    'registrar@dcrustm.ac.in',
    '+91-130-2484005',
    'Murthal',
    'Haryana',
    true,
    'active'
  )
  ON CONFLICT (organization_id, code) DO UPDATE SET
    slug = EXCLUDED.slug,
    primary_color = EXCLUDED.primary_color,
    secondary_color = EXCLUDED.secondary_color,
    city = EXCLUDED.city,
    state = EXCLUDED.state,
    verified = EXCLUDED.verified;

  -- C. IIT Delhi (iitd)
  INSERT INTO app.organizations (name, slug, website, email, status)
  VALUES ('Indian Institute of Technology Delhi', 'iitd', 'https://home.iitd.ac.in', 'webmaster@iitd.ac.in', 'active')
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_iitd_org;

  INSERT INTO app.institutions (
    organization_id, name, code, slug, type, logo_url, primary_color, secondary_color, website, email, phone, city, state, verified, status
  ) VALUES (
    v_iitd_org,
    'IIT Delhi',
    'IITD',
    'iitd',
    'engineering',
    'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=200&q=80',
    '#dc2626',
    '#b91c1c',
    'https://home.iitd.ac.in',
    'info@iitd.ac.in',
    '+91-11-26597135',
    'New Delhi',
    'Delhi',
    true,
    'active'
  )
  ON CONFLICT (organization_id, code) DO UPDATE SET
    slug = EXCLUDED.slug,
    primary_color = EXCLUDED.primary_color,
    secondary_color = EXCLUDED.secondary_color,
    city = EXCLUDED.city,
    state = EXCLUDED.state,
    verified = EXCLUDED.verified;

  -- D. Demo University (demo)
  INSERT INTO app.organizations (name, slug, website, email, status)
  VALUES ('Demo University', 'demo', 'https://demo.campusdex.com', 'support@campusdex.com', 'active')
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_demo_org;

  INSERT INTO app.institutions (
    organization_id, name, code, slug, type, logo_url, primary_color, secondary_color, website, email, phone, city, state, verified, status
  ) VALUES (
    v_demo_org,
    'Demo Campus',
    'DEMO',
    'demo',
    'other',
    'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=200&q=80',
    '#7c3aed',
    '#6d28d9',
    'https://demo.campusdex.com',
    'demo@campusdex.com',
    '+1-800-CAMPUS',
    'Online',
    'Global',
    true,
    'active'
  )
  ON CONFLICT (organization_id, code) DO UPDATE SET
    slug = EXCLUDED.slug,
    primary_color = EXCLUDED.primary_color,
    secondary_color = EXCLUDED.secondary_color,
    city = EXCLUDED.city,
    state = EXCLUDED.state,
    verified = EXCLUDED.verified;
END $$;

-- 3. Multi-Tenant Subdomain Resolver RPC Function
CREATE OR REPLACE FUNCTION app.resolve_institution(p_domain text)
RETURNS TABLE (
  id              uuid,
  name            text,
  code            text,
  slug            text,
  logo_url        text,
  cover_image     text,
  primary_color   text,
  secondary_color text,
  website         text,
  email           text,
  phone           text,
  city            text,
  state           text,
  verified        boolean,
  status          app.tenant_status,
  organization_id uuid,
  org_name        text,
  org_slug        text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  WITH norm AS (SELECT app.normalize_domain(p_domain) AS d)
  SELECT i.id, i.name, i.code, COALESCE(i.slug, lower(i.code)), i.logo_url, i.cover_image,
         COALESCE(i.primary_color, '#2563eb') AS primary_color,
         COALESCE(i.secondary_color, '#1d4ed8') AS secondary_color,
         i.website, i.email, i.phone, i.city, i.state, COALESCE(i.verified, true) AS verified,
         i.status, o.id AS organization_id, o.name AS org_name, o.slug AS org_slug
  FROM app.institutions i
  JOIN app.organizations o ON o.id = i.organization_id
  CROSS JOIN norm
  WHERE i.status = 'active'
    AND o.status = 'active'
    AND (
      lower(i.slug) = norm.d
      OR lower(i.domain) = norm.d
      OR lower(i.code) = norm.d
      OR lower(o.slug) = norm.d
    )
  ORDER BY (lower(i.slug) = norm.d OR lower(i.domain) = norm.d) DESC
  LIMIT 1;
$$;

-- 4. Expose public wrapper for resolve_institution (anon accessibility)
CREATE OR REPLACE FUNCTION public.resolve_institution(p_domain text)
RETURNS TABLE (
  id              uuid,
  name            text,
  code            text,
  slug            text,
  logo_url        text,
  cover_image     text,
  primary_color   text,
  secondary_color text,
  website         text,
  email           text,
  phone           text,
  city            text,
  state           text,
  verified        boolean,
  status          app.tenant_status,
  organization_id uuid,
  org_name        text,
  org_slug        text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT * FROM app.resolve_institution(p_domain);
$$;

-- 5. RPC to get all active institutions for the College Selector
CREATE OR REPLACE FUNCTION public.get_active_institutions()
RETURNS TABLE (
  id              uuid,
  name            text,
  code            text,
  slug            text,
  logo_url        text,
  primary_color   text,
  secondary_color text,
  city            text,
  state           text,
  verified        boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT i.id, i.name, i.code, COALESCE(i.slug, lower(i.code)) AS slug, i.logo_url,
         COALESCE(i.primary_color, '#2563eb') AS primary_color,
         COALESCE(i.secondary_color, '#1d4ed8') AS secondary_color,
         i.city, i.state, COALESCE(i.verified, true) AS verified
  FROM app.institutions i
  JOIN app.organizations o ON o.id = i.organization_id
  WHERE i.status = 'active' AND o.status = 'active'
  ORDER BY i.verified DESC, i.name ASC;
$$;

GRANT EXECUTE ON FUNCTION app.resolve_institution(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_institution(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_active_institutions() TO anon, authenticated, service_role;
