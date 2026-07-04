-- ============================================================================
-- CampusDex — Multi-Tenant Core (100)
-- ----------------------------------------------------------------------------
-- The tenancy backbone: Platform → Organization → Institution → Users.
--
-- The entire new multi-tenant product lives in a dedicated `app` schema. This:
--   • avoids collisions with the legacy single-tenant `public` tables
--     (clubs/events/certificates/… already exist there),
--   • lets the legacy app keep running untouched during cutover,
--   • makes the "CampusDex = clubs/events/engagement only" boundary physical.
--
-- IMPORTANT (Supabase): add `app` to Settings → API → Exposed schemas so the
-- PostgREST/JS client can reach it via `supabase.schema('app')`.
--
-- Every tenant-owned row carries organization_id + institution_id, and Row
-- Level Security makes tenant isolation non-optional — the DB is the final
-- authority; the app layer is never trusted for access control.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS app;
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Expose the schema to the API roles. RLS still governs which ROWS are visible.
GRANT USAGE ON SCHEMA app TO anon, authenticated, service_role;

-- ============================================================================
-- ENUMS
-- ============================================================================
DO $$ BEGIN
  CREATE TYPE app.system_role AS ENUM (
    'super_admin', 'organization_admin', 'institution_admin', 'faculty', 'student'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE app.faculty_designation AS ENUM (
    'director', 'principal', 'club_mentor', 'faculty_coordinator'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE app.tenant_status AS ENUM ('pending', 'active', 'suspended', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE app.subscription_tier AS ENUM ('free', 'starter', 'growth', 'enterprise');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE app.subscription_status AS ENUM ('trialing', 'active', 'past_due', 'canceled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE app.institution_type AS ENUM (
    'engineering', 'medical', 'management', 'arts_science',
    'architecture', 'hotel_management', 'law', 'university', 'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;


-- ============================================================================
-- TABLES
-- ============================================================================
CREATE TABLE IF NOT EXISTS app.organizations (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  slug          text UNIQUE NOT NULL,
  logo_url      text,
  website       text,
  email         text,
  status        app.tenant_status NOT NULL DEFAULT 'active',
  branding      jsonb NOT NULL DEFAULT '{}'::jsonb,
  settings      jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app.subscriptions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id    uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  tier               app.subscription_tier NOT NULL DEFAULT 'free',
  status             app.subscription_status NOT NULL DEFAULT 'trialing',
  max_institutions   integer,
  max_users          integer,
  current_period_end timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_org ON app.subscriptions(organization_id);

CREATE TABLE IF NOT EXISTS app.institutions (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  name             text NOT NULL,
  code             text NOT NULL,
  type             app.institution_type NOT NULL DEFAULT 'other',
  logo_url         text,
  email            text,
  address          text,
  status           app.tenant_status NOT NULL DEFAULT 'active',
  settings         jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);
CREATE INDEX IF NOT EXISTS idx_institutions_org ON app.institutions(organization_id);

CREATE TABLE IF NOT EXISTS app.users (
  id               uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id  uuid REFERENCES app.organizations(id) ON DELETE CASCADE,
  institution_id   uuid REFERENCES app.institutions(id) ON DELETE CASCADE,
  role             app.system_role NOT NULL DEFAULT 'student',
  full_name        text NOT NULL,
  email            text NOT NULL,
  avatar_url       text,
  phone            text,
  status           app.tenant_status NOT NULL DEFAULT 'pending',
  approved_by      uuid REFERENCES app.users(id) ON DELETE SET NULL,
  approved_at      timestamptz,
  last_seen_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_super_admin_no_tenant CHECK (
    role <> 'super_admin' OR (organization_id IS NULL AND institution_id IS NULL)
  ),
  CONSTRAINT chk_org_admin_scope CHECK (
    role <> 'organization_admin' OR (organization_id IS NOT NULL AND institution_id IS NULL)
  ),
  CONSTRAINT chk_institution_scope CHECK (
    role NOT IN ('institution_admin', 'faculty', 'student')
    OR (organization_id IS NOT NULL AND institution_id IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS idx_users_org ON app.users(organization_id);
CREATE INDEX IF NOT EXISTS idx_users_institution ON app.users(institution_id);
CREATE INDEX IF NOT EXISTS idx_users_role ON app.users(role);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_ci ON app.users(lower(email));

CREATE TABLE IF NOT EXISTS app.faculty_profiles (
  user_id        uuid PRIMARY KEY REFERENCES app.users(id) ON DELETE CASCADE,
  institution_id uuid NOT NULL REFERENCES app.institutions(id) ON DELETE CASCADE,
  designation    app.faculty_designation NOT NULL DEFAULT 'faculty_coordinator',
  employee_id    text,
  department     text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institution_id, employee_id)
);
CREATE INDEX IF NOT EXISTS idx_faculty_profiles_inst ON app.faculty_profiles(institution_id);

CREATE TABLE IF NOT EXISTS app.student_profiles (
  user_id        uuid PRIMARY KEY REFERENCES app.users(id) ON DELETE CASCADE,
  institution_id uuid NOT NULL REFERENCES app.institutions(id) ON DELETE CASCADE,
  student_id     text,
  course         text,
  branch         text,
  year           integer CHECK (year BETWEEN 1 AND 6),
  section        text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institution_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_student_profiles_inst ON app.student_profiles(institution_id);

CREATE TABLE IF NOT EXISTS app.audit_logs (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id   uuid REFERENCES app.organizations(id) ON DELETE SET NULL,
  institution_id    uuid REFERENCES app.institutions(id) ON DELETE SET NULL,
  actor_id          uuid REFERENCES app.users(id) ON DELETE SET NULL,
  actor_role        app.system_role,
  action            text NOT NULL,
  resource_type     text NOT NULL,
  resource_id       uuid,
  metadata          jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address        inet,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_org      ON app.audit_logs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_inst     ON app.audit_logs(institution_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_actor    ON app.audit_logs(actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_resource ON app.audit_logs(resource_type, resource_id);


-- ============================================================================
-- TENANCY HELPER FUNCTIONS  (SECURITY DEFINER → read app.users without RLS
-- recursion; the trusted primitives every RLS policy is built from)
-- ============================================================================
CREATE OR REPLACE FUNCTION app.current_app_role()
RETURNS app.system_role
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT role FROM app.users WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION app.current_org()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT organization_id FROM app.users WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION app.current_institution()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT institution_id FROM app.users WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION app.is_active_user()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT EXISTS (SELECT 1 FROM app.users WHERE id = auth.uid() AND status = 'active');
$$;

CREATE OR REPLACE FUNCTION app.is_super_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT EXISTS (
    SELECT 1 FROM app.users
    WHERE id = auth.uid() AND role = 'super_admin' AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION app.can_admin_org(target_org uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT app.is_super_admin()
      OR EXISTS (
        SELECT 1 FROM app.users
        WHERE id = auth.uid() AND status = 'active'
          AND role = 'organization_admin' AND organization_id = target_org
      );
$$;

CREATE OR REPLACE FUNCTION app.can_admin_institution(target_inst uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT app.is_super_admin()
      OR EXISTS (
        SELECT 1 FROM app.institutions i
        WHERE i.id = target_inst AND app.can_admin_org(i.organization_id)
      )
      OR EXISTS (
        SELECT 1 FROM app.users
        WHERE id = auth.uid() AND status = 'active'
          AND role = 'institution_admin' AND institution_id = target_inst
      );
$$;

CREATE OR REPLACE FUNCTION app.can_read_institution(target_inst uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT app.is_super_admin()
      OR EXISTS (
        SELECT 1
        FROM app.institutions i
        JOIN app.users u ON u.id = auth.uid()
        WHERE i.id = target_inst AND u.status = 'active'
          AND (
            u.institution_id = i.id
            OR (u.role = 'organization_admin' AND u.organization_id = i.organization_id)
          )
      );
$$;

-- Audit writer (only path to insert into app.audit_logs).
CREATE OR REPLACE FUNCTION app.write_audit_log(
  p_action text, p_resource_type text,
  p_resource_id uuid DEFAULT NULL, p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = app, public AS $$
DECLARE u app.users;
BEGIN
  SELECT * INTO u FROM app.users WHERE id = auth.uid();
  INSERT INTO app.audit_logs
    (organization_id, institution_id, actor_id, actor_role,
     action, resource_type, resource_id, metadata)
  VALUES
    (u.organization_id, u.institution_id, u.id, u.role,
     p_action, p_resource_type, p_resource_id, COALESCE(p_metadata, '{}'::jsonb));
END;
$$;

CREATE OR REPLACE FUNCTION app.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['organizations','institutions','users','subscriptions'] LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS trg_touch_%1$s ON app.%1$s;
       CREATE TRIGGER trg_touch_%1$s BEFORE UPDATE ON app.%1$s
       FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();', t);
  END LOOP;
END $$;


-- ============================================================================
-- GRANTS  (table privileges; RLS restricts the actual rows)
-- ============================================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA app TO authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA app TO anon;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA app TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA app GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA app GRANT SELECT ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA app GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;


-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
ALTER TABLE app.organizations    ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.subscriptions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.institutions     ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.users            ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.faculty_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.audit_logs       ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.users FORCE ROW LEVEL SECURITY;

-- ORGANIZATIONS
DROP POLICY IF EXISTS org_select ON app.organizations;
CREATE POLICY org_select ON app.organizations FOR SELECT USING (app.is_super_admin() OR id = app.current_org());
DROP POLICY IF EXISTS org_insert ON app.organizations;
CREATE POLICY org_insert ON app.organizations FOR INSERT WITH CHECK (app.is_super_admin());
DROP POLICY IF EXISTS org_update ON app.organizations;
CREATE POLICY org_update ON app.organizations FOR UPDATE USING (app.can_admin_org(id));
DROP POLICY IF EXISTS org_delete ON app.organizations;
CREATE POLICY org_delete ON app.organizations FOR DELETE USING (app.is_super_admin());

-- SUBSCRIPTIONS
DROP POLICY IF EXISTS sub_select ON app.subscriptions;
CREATE POLICY sub_select ON app.subscriptions FOR SELECT USING (app.is_super_admin() OR organization_id = app.current_org());
DROP POLICY IF EXISTS sub_write ON app.subscriptions;
CREATE POLICY sub_write ON app.subscriptions FOR ALL USING (app.is_super_admin()) WITH CHECK (app.is_super_admin());

-- INSTITUTIONS
DROP POLICY IF EXISTS inst_select ON app.institutions;
CREATE POLICY inst_select ON app.institutions FOR SELECT USING (app.can_read_institution(id));
DROP POLICY IF EXISTS inst_insert ON app.institutions;
CREATE POLICY inst_insert ON app.institutions FOR INSERT WITH CHECK (app.can_admin_org(organization_id));
DROP POLICY IF EXISTS inst_update ON app.institutions;
CREATE POLICY inst_update ON app.institutions FOR UPDATE USING (app.can_admin_institution(id));
DROP POLICY IF EXISTS inst_delete ON app.institutions;
CREATE POLICY inst_delete ON app.institutions FOR DELETE USING (app.can_admin_org(organization_id));

-- USERS
DROP POLICY IF EXISTS users_select ON app.users;
CREATE POLICY users_select ON app.users FOR SELECT USING (
  id = auth.uid()
  OR app.is_super_admin()
  OR (institution_id IS NOT NULL AND app.can_read_institution(institution_id))
  OR (organization_id IS NOT NULL AND app.can_admin_org(organization_id))
);
DROP POLICY IF EXISTS users_update_self ON app.users;
CREATE POLICY users_update_self ON app.users FOR UPDATE USING (id = auth.uid());
DROP POLICY IF EXISTS users_update_admin ON app.users;
CREATE POLICY users_update_admin ON app.users FOR UPDATE USING (
  app.is_super_admin()
  OR (institution_id IS NOT NULL AND app.can_admin_institution(institution_id))
  OR (organization_id IS NOT NULL AND app.can_admin_org(organization_id))
);
DROP POLICY IF EXISTS users_insert_admin ON app.users;
CREATE POLICY users_insert_admin ON app.users FOR INSERT WITH CHECK (
  app.is_super_admin()
  OR (role IN ('institution_admin','faculty','student') AND app.can_admin_institution(institution_id))
  OR (role = 'institution_admin' AND app.can_admin_org(organization_id))
);

-- Freeze privileged columns on self-updates (defence-in-depth vs. RLS).
CREATE OR REPLACE FUNCTION app.protect_user_privileged_columns()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = app, public AS $$
BEGIN
  -- auth.uid() IS NULL ⇒ service_role / SQL editor / bootstrap: already trusted.
  IF auth.uid() IS NULL
     OR app.is_super_admin()
     OR app.can_admin_institution(OLD.institution_id)
     OR app.can_admin_org(OLD.organization_id) THEN
    RETURN NEW;
  END IF;
  NEW.role            := OLD.role;
  NEW.organization_id := OLD.organization_id;
  NEW.institution_id  := OLD.institution_id;
  NEW.status          := OLD.status;
  NEW.approved_by     := OLD.approved_by;
  NEW.approved_at     := OLD.approved_at;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_protect_users ON app.users;
CREATE TRIGGER trg_protect_users BEFORE UPDATE ON app.users
  FOR EACH ROW EXECUTE FUNCTION app.protect_user_privileged_columns();

-- FACULTY / STUDENT PROFILES
DROP POLICY IF EXISTS faculty_select ON app.faculty_profiles;
CREATE POLICY faculty_select ON app.faculty_profiles FOR SELECT USING (app.can_read_institution(institution_id));
DROP POLICY IF EXISTS faculty_write ON app.faculty_profiles;
CREATE POLICY faculty_write ON app.faculty_profiles FOR ALL
  USING (user_id = auth.uid() OR app.can_admin_institution(institution_id))
  WITH CHECK (user_id = auth.uid() OR app.can_admin_institution(institution_id));

DROP POLICY IF EXISTS student_select ON app.student_profiles;
CREATE POLICY student_select ON app.student_profiles FOR SELECT USING (app.can_read_institution(institution_id));
DROP POLICY IF EXISTS student_write ON app.student_profiles;
CREATE POLICY student_write ON app.student_profiles FOR ALL
  USING (user_id = auth.uid() OR app.can_admin_institution(institution_id))
  WITH CHECK (user_id = auth.uid() OR app.can_admin_institution(institution_id));

-- AUDIT LOGS (read-only to admins; writes only via app.write_audit_log)
DROP POLICY IF EXISTS audit_select ON app.audit_logs;
CREATE POLICY audit_select ON app.audit_logs FOR SELECT USING (
  app.is_super_admin()
  OR (institution_id IS NOT NULL AND app.can_admin_institution(institution_id))
  OR (organization_id IS NOT NULL AND app.can_admin_org(organization_id))
);


-- ============================================================================
-- SIGNUP TRIGGER  — self-registration creates a PENDING faculty/student scoped
-- to the institution in signup metadata. Admin roles are provisioned elsewhere.
-- ============================================================================
CREATE OR REPLACE FUNCTION app.handle_new_app_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = app, public AS $$
DECLARE
  meta   jsonb := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
  v_inst uuid  := NULLIF(meta->>'institution_id','')::uuid;
  v_org  uuid;
  v_role app.system_role := COALESCE((meta->>'role')::app.system_role, 'student');
BEGIN
  IF v_role NOT IN ('faculty','student') THEN v_role := 'student'; END IF;
  IF v_inst IS NOT NULL THEN
    SELECT organization_id INTO v_org FROM app.institutions WHERE id = v_inst;
  END IF;

  INSERT INTO app.users (id, organization_id, institution_id, role, full_name, email, status)
  VALUES (
    NEW.id, v_org, v_inst, v_role,
    COALESCE(meta->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email, 'pending'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_app ON auth.users;
CREATE TRIGGER on_auth_user_created_app
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION app.handle_new_app_user();
