-- ============================================================================
-- CampusDex — Platform Bootstrap (103)
-- ----------------------------------------------------------------------------
-- Idempotent helper to stand up the first tenant and promote the platform
-- operator. Run from the Supabase SQL editor / service role AFTER the operator
-- has signed up through normal auth (so an auth.users row + app.users row via
-- the signup trigger already exist for p_super_email).
--
-- Example:
--   SELECT * FROM app.bootstrap_platform(
--     p_super_email => 'campusdex1@gmail.com',
--     p_org_name    => 'Gateway Education',
--     p_org_slug    => 'gateway',
--     p_inst_name   => 'Gateway Institute of Engineering & Technology',
--     p_inst_code   => 'GIET',
--     p_inst_type   => 'engineering'
--   );
--
-- Returns the new organization_id + institution_id, which you then feed to
-- app.backfill_tenant(...) if migrating legacy data.
-- ============================================================================

CREATE OR REPLACE FUNCTION app.bootstrap_platform(
  p_super_email text,
  p_org_name    text,
  p_org_slug    text,
  p_inst_name   text,
  p_inst_code   text,
  p_inst_type   app.institution_type DEFAULT 'other'
)
RETURNS TABLE (out_organization_id uuid, out_institution_id uuid, out_super_admin_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = app, public AS $$
DECLARE v_org uuid; v_inst uuid; v_super uuid;
BEGIN
  -- Organization (idempotent on slug).
  INSERT INTO app.organizations (name, slug, email, status)
  VALUES (p_org_name, p_org_slug, p_super_email, 'active')
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_org;

  -- Enterprise subscription for the bootstrap org.
  INSERT INTO app.subscriptions (organization_id, tier, status)
  VALUES (v_org, 'enterprise', 'active')
  ON CONFLICT (organization_id) DO NOTHING;

  -- Institution (idempotent on org+code).
  INSERT INTO app.institutions (organization_id, name, code, type, status)
  VALUES (v_org, p_inst_name, p_inst_code, p_inst_type, 'active')
  ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_inst;

  -- Promote the operator to super_admin (tenant columns nulled per the
  -- chk_super_admin_no_tenant constraint). The privileged-column trigger
  -- allows this because auth.uid() is NULL in a service-role/SQL context.
  UPDATE app.users
     SET role = 'super_admin', status = 'active',
         organization_id = NULL, institution_id = NULL, approved_at = now()
   WHERE lower(email) = lower(p_super_email)
  RETURNING id INTO v_super;

  IF v_super IS NULL THEN
    RAISE NOTICE 'No app.users row for % yet — have them sign up first, then re-run.', p_super_email;
  END IF;

  out_organization_id := v_org; out_institution_id := v_inst; out_super_admin_id := v_super;
  RETURN NEXT;
END;
$$;

-- Convenience: promote/attach an institution admin by email (idempotent).
CREATE OR REPLACE FUNCTION app.assign_institution_admin(p_email text, p_institution uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = app, public AS $$
DECLARE v_org uuid; v_id uuid;
BEGIN
  SELECT organization_id INTO v_org FROM app.institutions WHERE id = p_institution;
  IF v_org IS NULL THEN RAISE EXCEPTION 'Institution % not found', p_institution; END IF;

  UPDATE app.users
     SET role = 'institution_admin', status = 'active',
         organization_id = v_org, institution_id = p_institution, approved_at = now()
   WHERE lower(email) = lower(p_email)
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN RAISE NOTICE 'No app.users row for % — sign up first.', p_email; END IF;
  RETURN v_id;
END;
$$;
