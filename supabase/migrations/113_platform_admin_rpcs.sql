-- ============================================================================
-- CampusDex — Platform Admin RPCs for the (legacy) Admin Dashboard (113)
-- ----------------------------------------------------------------------------
-- The legacy /admin dashboard is shared by admins and superadmins. Superadmins
-- get extra platform capabilities (organizations, institutions, platform-wide
-- analytics) that live in the multi-tenant `app` schema.
--
-- Since `app` is not exposed to PostgREST, these operations are surfaced as
-- `public.sa_*` SECURITY DEFINER functions. They are hard-guarded: every one
-- refuses unless the caller is a legacy superadmin (profiles.role='superadmin').
-- A regular admin calling them gets an exception — the DB, not the UI, enforces
-- this, so nothing here affects the normal admin experience.
-- ============================================================================

-- Authorization primitive: is the caller a legacy superadmin?
CREATE OR REPLACE FUNCTION public.is_legacy_superadmin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'superadmin'
  );
$$;

-- --- Platform-wide analytics ------------------------------------------------
CREATE OR REPLACE FUNCTION public.sa_platform_stats()
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = app, public AS $$
BEGIN
  IF NOT public.is_legacy_superadmin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
  RETURN json_build_object(
    'organizations', (SELECT count(*) FROM app.organizations),
    'institutions',  (SELECT count(*) FROM app.institutions),
    'users',         (SELECT count(*) FROM app.users),
    'clubs',         (SELECT count(*) FROM app.clubs),
    'events',        (SELECT count(*) FROM app.events)
  );
END;
$$;

-- --- Organizations ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sa_list_organizations()
RETURNS TABLE (
  id                uuid,
  name              text,
  slug              text,
  domain            text,
  status            text,
  institution_count bigint,
  created_at        timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = app, public AS $$
BEGIN
  IF NOT public.is_legacy_superadmin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
  RETURN QUERY
    SELECT o.id, o.name, o.slug, o.domain, o.status::text,
           (SELECT count(*) FROM app.institutions i WHERE i.organization_id = o.id),
           o.created_at
    FROM app.organizations o
    ORDER BY o.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.sa_create_organization(
  p_name text, p_slug text, p_domain text DEFAULT NULL, p_email text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = app, public AS $$
DECLARE v_id uuid; v_slug text := lower(btrim(p_slug));
BEGIN
  IF NOT public.is_legacy_superadmin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF coalesce(btrim(p_name),'') = '' OR v_slug = '' THEN
    RAISE EXCEPTION 'Name and slug are required';
  END IF;
  IF EXISTS (SELECT 1 FROM app.organizations WHERE slug = v_slug) THEN
    RAISE EXCEPTION 'An organization with that slug already exists';
  END IF;

  INSERT INTO app.organizations (name, slug, domain, email, status)
  VALUES (btrim(p_name), v_slug, app.normalize_domain(p_domain), p_email, 'active')
  RETURNING id INTO v_id;

  INSERT INTO app.subscriptions (organization_id, tier, status)
  VALUES (v_id, 'enterprise', 'active')
  ON CONFLICT (organization_id) DO NOTHING;

  RETURN v_id;
END;
$$;

-- --- Institutions -----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sa_list_institutions(p_org uuid DEFAULT NULL)
RETURNS TABLE (
  id              uuid,
  organization_id uuid,
  org_name        text,
  name            text,
  code            text,
  type            text,
  domain          text,
  status          text,
  created_at      timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = app, public AS $$
BEGIN
  IF NOT public.is_legacy_superadmin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
  RETURN QUERY
    SELECT i.id, i.organization_id, o.name, i.name, i.code, i.type::text,
           i.domain, i.status::text, i.created_at
    FROM app.institutions i
    JOIN app.organizations o ON o.id = i.organization_id
    WHERE p_org IS NULL OR i.organization_id = p_org
    ORDER BY o.name, i.name;
END;
$$;

CREATE OR REPLACE FUNCTION public.sa_create_institution(
  p_org uuid, p_name text, p_code text,
  p_type text DEFAULT 'other', p_domain text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = app, public AS $$
DECLARE v_id uuid; v_code text := upper(btrim(p_code));
BEGIN
  IF NOT public.is_legacy_superadmin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF p_org IS NULL OR coalesce(btrim(p_name),'') = '' OR v_code = '' THEN
    RAISE EXCEPTION 'Organization, name and code are required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM app.organizations WHERE id = p_org) THEN
    RAISE EXCEPTION 'Organization not found';
  END IF;
  IF EXISTS (SELECT 1 FROM app.institutions WHERE organization_id = p_org AND code = v_code) THEN
    RAISE EXCEPTION 'An institution with that code already exists in this organization';
  END IF;

  INSERT INTO app.institutions (organization_id, name, code, type, domain, status)
  VALUES (
    p_org, btrim(p_name), v_code,
    COALESCE(NULLIF(p_type,'')::app.institution_type, 'other'),
    app.normalize_domain(p_domain), 'active'
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_legacy_superadmin()                                TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sa_platform_stats()                                   TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sa_list_organizations()                               TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sa_create_organization(text, text, text, text)        TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sa_list_institutions(uuid)                            TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sa_create_institution(uuid, text, text, text, text)   TO authenticated, service_role;
