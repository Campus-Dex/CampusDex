-- ============================================================================
-- CampusDex — Fix Account Creation Database Errors (161)
-- ----------------------------------------------------------------------------
-- 1. Updates app.users check constraint (chk_institution_scope) to allow
--    unassigned/pending users (organization_id IS NULL AND institution_id IS NULL).
-- 2. Hardens app.handle_new_app_user() to safely parse institution_id metadata
--    (handling UUIDs, string codes like 'inst-ge-001' / 'GE', email domain resolution,
--    and default active institution fallback without throwing 22P02 invalid UUID syntax errors).
-- 3. Hardens public.handle_new_user() with NULLIF for empty usernames/roll_nos,
--    automatic unique fallback generation, and ON CONFLICT (id) DO UPDATE.
-- 4. Hardens public.create_wallet_for_new_user() with ON CONFLICT DO NOTHING.
-- ============================================================================

-- 1. Update check constraint on app.users to allow unassigned/pending users
ALTER TABLE app.users DROP CONSTRAINT IF EXISTS chk_institution_scope;
ALTER TABLE app.users ADD CONSTRAINT chk_institution_scope CHECK (
  role NOT IN ('institution_admin', 'faculty', 'student')
  OR (organization_id IS NOT NULL AND institution_id IS NOT NULL)
  OR (organization_id IS NULL AND institution_id IS NULL)
);

-- 2. Update app.handle_new_app_user trigger function
CREATE OR REPLACE FUNCTION app.handle_new_app_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = app, public AS $$
DECLARE
  meta          jsonb := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
  v_raw_inst_id text  := NULLIF(TRIM(meta->>'institution_id'), '');
  v_inst        uuid  := NULL;
  v_org         uuid  := NULL;
  v_role        app.system_role := COALESCE((meta->>'role')::app.system_role, 'student');
  v_domain      text;
BEGIN
  IF v_role NOT IN ('faculty','student') THEN v_role := 'student'; END IF;

  -- 1. Attempt lookup by institution_id string (UUID or code/slug)
  IF v_raw_inst_id IS NOT NULL THEN
    -- Check if it matches UUID pattern
    IF v_raw_inst_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      SELECT id, organization_id INTO v_inst, v_org
      FROM app.institutions WHERE id = v_raw_inst_id::uuid;
    END IF;

    -- If not found by UUID, try lookup by institution code or slug
    IF v_inst IS NULL THEN
      SELECT i.id, i.organization_id INTO v_inst, v_org
      FROM app.institutions i
      WHERE lower(i.code) = lower(v_raw_inst_id)
         OR lower(i.code) = lower(replace(v_raw_inst_id, 'inst-', ''))
      LIMIT 1;
    END IF;
  END IF;

  -- 2. If no institution found, try resolving via user's email domain
  IF v_inst IS NULL AND NEW.email IS NOT NULL THEN
    v_domain := split_part(NEW.email, '@', 2);
    IF v_domain IS NOT NULL AND v_domain <> '' THEN
      SELECT i.id, i.organization_id INTO v_inst, v_org
      FROM app.institutions i
      JOIN app.organizations o ON o.id = i.organization_id
      WHERE (lower(o.domain) = lower(v_domain) OR lower(i.code) = lower(v_domain))
        AND i.status = 'active'
      LIMIT 1;
    END IF;
  END IF;

  -- 3. Fallback to default active institution if unassigned
  IF v_inst IS NULL THEN
    SELECT i.id, i.organization_id INTO v_inst, v_org
    FROM app.institutions i
    WHERE i.status = 'active'
    ORDER BY i.created_at ASC
    LIMIT 1;
  END IF;

  INSERT INTO app.users (id, organization_id, institution_id, role, full_name, email, status)
  VALUES (
    NEW.id, v_org, v_inst, v_role,
    COALESCE(NULLIF(meta->>'full_name', ''), split_part(NEW.email, '@', 1)),
    NEW.email, 'pending'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), app.users.full_name),
    organization_id = COALESCE(app.users.organization_id, EXCLUDED.organization_id),
    institution_id = COALESCE(app.users.institution_id, EXCLUDED.institution_id),
    updated_at = now();

  RETURN NEW;
END;
$$;

-- 3. Update public.handle_new_user trigger function
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_username text;
  v_roll_no  text;
BEGIN
  -- Sanitize username and roll_no
  v_username := NULLIF(TRIM(LOWER(NEW.raw_user_meta_data->>'username')), '');
  v_roll_no  := NULLIF(TRIM(NEW.raw_user_meta_data->>'roll_no'), '');

  -- Fallback username if missing or empty
  IF v_username IS NULL THEN
    v_username := LOWER(REPLACE(COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), split_part(NEW.email, '@', 1)), ' ', '_')) || '_' || substr(gen_random_uuid()::text, 1, 4);
  END IF;

  -- Fallback roll_no if missing or empty
  IF v_roll_no IS NULL THEN
    v_roll_no := LOWER(REPLACE(COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), split_part(NEW.email, '@', 1)), ' ', '_')) || '_' || substr(gen_random_uuid()::text, 1, 4);
  END IF;

  INSERT INTO public.profiles (
    id, username, full_name, roll_no, email, phone, department, avatar_url, batch, college, domain
  )
  VALUES (
    NEW.id,
    v_username,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), NEW.email),
    v_roll_no,
    NEW.email,
    NEW.raw_user_meta_data->>'mobile_number',
    NEW.raw_user_meta_data->>'department',
    NEW.raw_user_meta_data->>'avatar_url',
    NEW.raw_user_meta_data->>'batch',
    NEW.raw_user_meta_data->>'college',
    NEW.raw_user_meta_data->>'domain'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name),
    updated_at = now();

  RETURN NEW;
END;
$$;

-- 4. Update public.create_wallet_for_new_user trigger function
CREATE OR REPLACE FUNCTION public.create_wallet_for_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.wallets (user_id, balance) VALUES (NEW.id, 0)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
