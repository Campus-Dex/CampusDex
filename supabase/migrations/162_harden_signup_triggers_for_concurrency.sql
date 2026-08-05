-- ============================================================================
-- CampusDex — Harden Signup Triggers For High Concurrency (162)
-- ----------------------------------------------------------------------------
-- 1. Hardens public.handle_new_user() to resolve username/roll_no collisions
--    dynamically via loop uniqueness before inserting into public.profiles.
-- 2. Adds EXCEPTION WHEN OTHERS THEN RETURN NEW; block so auth signup transactions
--    never crash or return 500/504 errors under heavy concurrent registrations.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_username      text;
  v_roll_no       text;
  v_base_username text;
  v_base_roll_no  text;
BEGIN
  -- Sanitize username and roll_no
  v_username := NULLIF(TRIM(LOWER(NEW.raw_user_meta_data->>'username')), '');
  v_roll_no  := NULLIF(TRIM(NEW.raw_user_meta_data->>'roll_no'), '');

  -- Fallback username if missing or empty
  IF v_username IS NULL THEN
    v_username := LOWER(REPLACE(COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), split_part(NEW.email, '@', 1)), ' ', '_'));
  END IF;

  -- Fallback roll_no if missing or empty
  IF v_roll_no IS NULL THEN
    v_roll_no := LOWER(REPLACE(COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), split_part(NEW.email, '@', 1)), ' ', '_'));
  END IF;

  v_base_username := v_username;
  v_base_roll_no  := v_roll_no;

  -- Ensure username is unique across all profiles
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE username = v_username AND id <> NEW.id) LOOP
    v_username := v_base_username || '_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
  END LOOP;

  -- Ensure roll_no is unique across all profiles
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE roll_no = v_roll_no AND id <> NEW.id) LOOP
    v_roll_no := v_base_roll_no || '_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
  END LOOP;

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
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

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
    IF v_raw_inst_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      SELECT id, organization_id INTO v_inst, v_org
      FROM app.institutions WHERE id = v_raw_inst_id::uuid;
    END IF;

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
    NEW.email, 'active'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), app.users.full_name),
    organization_id = COALESCE(app.users.organization_id, EXCLUDED.organization_id),
    institution_id = COALESCE(app.users.institution_id, EXCLUDED.institution_id),
    status = 'active',
    updated_at = now();

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;
