-- ============================================================================
-- CampusDex — Correct Gateway architecture college (114)
-- ----------------------------------------------------------------------------
-- Rename 'Gateway College of Architecture' (GCA) to
-- 'Gateway College of Architecture and Design' (GCAD). Idempotent and safe to
-- run whether or not the earlier seed (112) already created the row.
-- ============================================================================
DO $$
DECLARE v_org uuid;
BEGIN
  SELECT id INTO v_org FROM app.organizations WHERE slug = 'gateway';
  IF v_org IS NULL THEN RETURN; END IF;

  -- Correct an existing GCA row (guard against a pre-existing GCAD to avoid a
  -- unique (organization_id, code) collision).
  UPDATE app.institutions
     SET code = 'GCAD',
         name = 'Gateway College of Architecture and Design'
   WHERE organization_id = v_org
     AND code = 'GCA'
     AND NOT EXISTS (
       SELECT 1 FROM app.institutions
       WHERE organization_id = v_org AND code = 'GCAD'
     );

  -- Or create it if neither GCA nor GCAD exists yet.
  INSERT INTO app.institutions (organization_id, name, code, type, status)
  SELECT v_org, 'Gateway College of Architecture and Design', 'GCAD', 'architecture', 'active'
  WHERE NOT EXISTS (
    SELECT 1 FROM app.institutions WHERE organization_id = v_org AND code = 'GCAD'
  );
END $$;
