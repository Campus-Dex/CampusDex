-- ============================================================================
-- CampusDex — Clubs & Events Domain (101)  [schema: app]
-- ----------------------------------------------------------------------------
-- The engagement core: clubs, membership & leadership, join requests, club
-- feed, events + approval workflow, registration + QR check-in, volunteers,
-- certificates, gallery and feedback. Every row carries institution_id so RLS
-- enforces institution isolation. Leadership lives in club_members.role — a
-- student never needs a second account to hold a title.
-- ============================================================================

-- ============================================================================
-- ENUMS
-- ============================================================================
DO $$ BEGIN
  CREATE TYPE app.club_role AS ENUM (
    'president', 'vice_president', 'head', 'coordinator', 'volunteer', 'member'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE app.club_status AS ENUM ('active', 'inactive', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE app.join_request_status AS ENUM ('pending', 'approved', 'rejected', 'withdrawn');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE app.event_status AS ENUM (
    'draft', 'pending_approval', 'approved', 'rejected', 'ongoing', 'completed', 'cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE app.registration_status AS ENUM ('registered', 'waitlisted', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE app.volunteer_status AS ENUM ('assigned', 'confirmed', 'declined', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;


-- ============================================================================
-- CLUBS
-- ============================================================================
CREATE TABLE IF NOT EXISTS app.clubs (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  institution_id   uuid NOT NULL REFERENCES app.institutions(id) ON DELETE CASCADE,
  mentor_id        uuid REFERENCES app.users(id) ON DELETE SET NULL,
  name             text NOT NULL,
  slug             text NOT NULL,
  description      text,
  logo_url         text,
  banner_url       text,
  category         text,
  status           app.club_status NOT NULL DEFAULT 'active',
  member_count     integer NOT NULL DEFAULT 0,
  settings         jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by       uuid REFERENCES app.users(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institution_id, slug)
);
CREATE INDEX IF NOT EXISTS idx_clubs_inst   ON app.clubs(institution_id);
CREATE INDEX IF NOT EXISTS idx_clubs_org    ON app.clubs(organization_id);
CREATE INDEX IF NOT EXISTS idx_clubs_mentor ON app.clubs(mentor_id);

CREATE TABLE IF NOT EXISTS app.club_members (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id         uuid NOT NULL REFERENCES app.clubs(id) ON DELETE CASCADE,
  institution_id  uuid NOT NULL REFERENCES app.institutions(id) ON DELETE CASCADE,
  student_id      uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  role            app.club_role NOT NULL DEFAULT 'member',
  title           text,
  joined_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (club_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_club_members_club    ON app.club_members(club_id);
CREATE INDEX IF NOT EXISTS idx_club_members_student ON app.club_members(student_id);
CREATE INDEX IF NOT EXISTS idx_club_members_role    ON app.club_members(club_id, role);

CREATE TABLE IF NOT EXISTS app.club_join_requests (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id         uuid NOT NULL REFERENCES app.clubs(id) ON DELETE CASCADE,
  institution_id  uuid NOT NULL REFERENCES app.institutions(id) ON DELETE CASCADE,
  student_id      uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  message         text,
  status          app.join_request_status NOT NULL DEFAULT 'pending',
  reviewed_by     uuid REFERENCES app.users(id) ON DELETE SET NULL,
  reviewed_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (club_id, student_id, status)
);
CREATE INDEX IF NOT EXISTS idx_join_requests_club ON app.club_join_requests(club_id, status);

CREATE TABLE IF NOT EXISTS app.club_announcements (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id         uuid NOT NULL REFERENCES app.clubs(id) ON DELETE CASCADE,
  institution_id  uuid NOT NULL REFERENCES app.institutions(id) ON DELETE CASCADE,
  author_id       uuid REFERENCES app.users(id) ON DELETE SET NULL,
  title           text,
  content         text NOT NULL,
  media_urls      text[] NOT NULL DEFAULT '{}',
  pinned          boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_club_announcements_club ON app.club_announcements(club_id, created_at DESC);


-- ============================================================================
-- EVENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS app.events (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id   uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  institution_id    uuid NOT NULL REFERENCES app.institutions(id) ON DELETE CASCADE,
  club_id           uuid REFERENCES app.clubs(id) ON DELETE SET NULL,
  title             text NOT NULL,
  description       text,
  banner_url        text,
  venue             text,
  category          text,
  is_flagship       boolean NOT NULL DEFAULT false,
  start_date        timestamptz NOT NULL,
  end_date          timestamptz NOT NULL,
  capacity          integer,
  registered_count  integer NOT NULL DEFAULT 0,
  checked_in_count  integer NOT NULL DEFAULT 0,
  status            app.event_status NOT NULL DEFAULT 'draft',
  created_by        uuid REFERENCES app.users(id) ON DELETE SET NULL,
  approved_by       uuid REFERENCES app.users(id) ON DELETE SET NULL,
  approved_at       timestamptz,
  rejection_reason  text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_event_dates CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS idx_events_inst   ON app.events(institution_id, start_date);
CREATE INDEX IF NOT EXISTS idx_events_club   ON app.events(club_id);
CREATE INDEX IF NOT EXISTS idx_events_status ON app.events(institution_id, status);

CREATE TABLE IF NOT EXISTS app.event_registrations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id        uuid NOT NULL REFERENCES app.events(id) ON DELETE CASCADE,
  institution_id  uuid NOT NULL REFERENCES app.institutions(id) ON DELETE CASCADE,
  student_id      uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  status          app.registration_status NOT NULL DEFAULT 'registered',
  qr_token        uuid NOT NULL DEFAULT gen_random_uuid(),
  checked_in      boolean NOT NULL DEFAULT false,
  checked_in_at   timestamptz,
  checked_in_by   uuid REFERENCES app.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, student_id),
  UNIQUE (qr_token)
);
CREATE INDEX IF NOT EXISTS idx_registrations_event   ON app.event_registrations(event_id);
CREATE INDEX IF NOT EXISTS idx_registrations_student ON app.event_registrations(student_id);

CREATE TABLE IF NOT EXISTS app.event_volunteers (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id          uuid NOT NULL REFERENCES app.events(id) ON DELETE CASCADE,
  institution_id    uuid NOT NULL REFERENCES app.institutions(id) ON DELETE CASCADE,
  student_id        uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  team              text,
  responsibilities  text,
  status            app.volunteer_status NOT NULL DEFAULT 'assigned',
  can_scan          boolean NOT NULL DEFAULT true,
  assigned_by       uuid REFERENCES app.users(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_volunteers_event   ON app.event_volunteers(event_id);
CREATE INDEX IF NOT EXISTS idx_volunteers_student ON app.event_volunteers(student_id);

CREATE TABLE IF NOT EXISTS app.certificates (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id        uuid NOT NULL REFERENCES app.events(id) ON DELETE CASCADE,
  institution_id  uuid NOT NULL REFERENCES app.institutions(id) ON DELETE CASCADE,
  student_id      uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  certificate_url text,
  serial_no       text UNIQUE,
  role_label      text DEFAULT 'Participant',
  issued_by       uuid REFERENCES app.users(id) ON DELETE SET NULL,
  issued_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, student_id, role_label)
);
CREATE INDEX IF NOT EXISTS idx_certificates_student ON app.certificates(student_id);
CREATE INDEX IF NOT EXISTS idx_certificates_event   ON app.certificates(event_id);

CREATE TABLE IF NOT EXISTS app.event_gallery (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id        uuid NOT NULL REFERENCES app.events(id) ON DELETE CASCADE,
  institution_id  uuid NOT NULL REFERENCES app.institutions(id) ON DELETE CASCADE,
  image_url       text NOT NULL,
  caption         text,
  uploaded_by     uuid REFERENCES app.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_gallery_event ON app.event_gallery(event_id);

CREATE TABLE IF NOT EXISTS app.event_feedback (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id        uuid NOT NULL REFERENCES app.events(id) ON DELETE CASCADE,
  institution_id  uuid NOT NULL REFERENCES app.institutions(id) ON DELETE CASCADE,
  student_id      uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  rating          integer CHECK (rating BETWEEN 1 AND 5),
  comment         text,
  responses       jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_feedback_event ON app.event_feedback(event_id);


-- ============================================================================
-- COUNTERS & TRIGGERS
-- ============================================================================
CREATE OR REPLACE FUNCTION app.sync_club_member_count()
RETURNS trigger LANGUAGE plpgsql SET search_path = app, public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE app.clubs SET member_count = member_count + 1 WHERE id = NEW.club_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE app.clubs SET member_count = GREATEST(member_count - 1, 0) WHERE id = OLD.club_id;
  END IF;
  RETURN NULL;
END; $$;
DROP TRIGGER IF EXISTS trg_club_member_count ON app.club_members;
CREATE TRIGGER trg_club_member_count
  AFTER INSERT OR DELETE ON app.club_members
  FOR EACH ROW EXECUTE FUNCTION app.sync_club_member_count();

CREATE OR REPLACE FUNCTION app.sync_event_registered_count()
RETURNS trigger LANGUAGE plpgsql SET search_path = app, public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE app.events SET registered_count = registered_count + 1 WHERE id = NEW.event_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE app.events SET registered_count = GREATEST(registered_count - 1, 0) WHERE id = OLD.event_id;
  END IF;
  RETURN NULL;
END; $$;
DROP TRIGGER IF EXISTS trg_event_registered_count ON app.event_registrations;
CREATE TRIGGER trg_event_registered_count
  AFTER INSERT OR DELETE ON app.event_registrations
  FOR EACH ROW EXECUTE FUNCTION app.sync_event_registered_count();

CREATE OR REPLACE FUNCTION app.sync_event_checkin()
RETURNS trigger LANGUAGE plpgsql SET search_path = app, public AS $$
BEGIN
  IF NEW.checked_in AND NOT OLD.checked_in THEN
    NEW.checked_in_at := COALESCE(NEW.checked_in_at, now());
    UPDATE app.events SET checked_in_count = checked_in_count + 1 WHERE id = NEW.event_id;
  ELSIF NOT NEW.checked_in AND OLD.checked_in THEN
    NEW.checked_in_at := NULL;
    UPDATE app.events SET checked_in_count = GREATEST(checked_in_count - 1, 0) WHERE id = NEW.event_id;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_event_checkin ON app.event_registrations;
CREATE TRIGGER trg_event_checkin
  BEFORE UPDATE OF checked_in ON app.event_registrations
  FOR EACH ROW EXECUTE FUNCTION app.sync_event_checkin();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['clubs','events'] LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS trg_touch_%1$s ON app.%1$s;
       CREATE TRIGGER trg_touch_%1$s BEFORE UPDATE ON app.%1$s
       FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();', t);
  END LOOP;
END $$;


-- ============================================================================
-- DOMAIN HELPER FUNCTIONS
-- ============================================================================
CREATE OR REPLACE FUNCTION app.has_club_role(target_club uuid, roles app.club_role[])
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT EXISTS (
    SELECT 1 FROM app.club_members
    WHERE club_id = target_club AND student_id = auth.uid() AND role = ANY(roles)
  );
$$;

CREATE OR REPLACE FUNCTION app.is_club_mentor(target_club uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT EXISTS (SELECT 1 FROM app.clubs WHERE id = target_club AND mentor_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION app.can_manage_club(target_club uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT EXISTS (
    SELECT 1 FROM app.clubs c
    WHERE c.id = target_club AND (
      app.can_admin_institution(c.institution_id)
      OR c.mentor_id = auth.uid()
      OR app.has_club_role(target_club, ARRAY['president','vice_president','head']::app.club_role[])
    )
  );
$$;

CREATE OR REPLACE FUNCTION app.can_manage_event(target_event uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT EXISTS (
    SELECT 1 FROM app.events e
    WHERE e.id = target_event AND (
      app.can_admin_institution(e.institution_id)
      OR e.created_by = auth.uid()
      OR (e.club_id IS NOT NULL AND app.can_manage_club(e.club_id))
    )
  );
$$;

CREATE OR REPLACE FUNCTION app.can_scan_event(target_event uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = app, public AS $$
  SELECT app.can_manage_event(target_event)
      OR EXISTS (
        SELECT 1 FROM app.event_volunteers v
        WHERE v.event_id = target_event AND v.student_id = auth.uid()
          AND v.can_scan AND v.status IN ('assigned','confirmed')
      );
$$;


-- ============================================================================
-- GRANTS (new tables/sequences created above)
-- ============================================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA app TO authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA app TO anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO anon, authenticated, service_role;


-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
ALTER TABLE app.clubs               ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.club_members        ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.club_join_requests  ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.club_announcements  ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.events              ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.event_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.event_volunteers    ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.certificates        ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.event_gallery       ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.event_feedback      ENABLE ROW LEVEL SECURITY;

-- CLUBS
DROP POLICY IF EXISTS clubs_select ON app.clubs;
CREATE POLICY clubs_select ON app.clubs FOR SELECT USING (app.can_read_institution(institution_id));
DROP POLICY IF EXISTS clubs_insert ON app.clubs;
CREATE POLICY clubs_insert ON app.clubs FOR INSERT WITH CHECK (app.can_admin_institution(institution_id));
DROP POLICY IF EXISTS clubs_update ON app.clubs;
CREATE POLICY clubs_update ON app.clubs FOR UPDATE USING (app.can_manage_club(id)) WITH CHECK (app.can_read_institution(institution_id));
DROP POLICY IF EXISTS clubs_delete ON app.clubs;
CREATE POLICY clubs_delete ON app.clubs FOR DELETE USING (app.can_admin_institution(institution_id));

-- CLUB MEMBERS
DROP POLICY IF EXISTS members_select ON app.club_members;
CREATE POLICY members_select ON app.club_members FOR SELECT USING (app.can_read_institution(institution_id));
DROP POLICY IF EXISTS members_insert ON app.club_members;
CREATE POLICY members_insert ON app.club_members FOR INSERT WITH CHECK (app.can_manage_club(club_id));
DROP POLICY IF EXISTS members_update ON app.club_members;
CREATE POLICY members_update ON app.club_members FOR UPDATE USING (app.can_manage_club(club_id));
DROP POLICY IF EXISTS members_delete ON app.club_members;
CREATE POLICY members_delete ON app.club_members FOR DELETE USING (app.can_manage_club(club_id) OR student_id = auth.uid());

-- JOIN REQUESTS
DROP POLICY IF EXISTS join_select ON app.club_join_requests;
CREATE POLICY join_select ON app.club_join_requests FOR SELECT USING (student_id = auth.uid() OR app.can_manage_club(club_id));
DROP POLICY IF EXISTS join_insert ON app.club_join_requests;
CREATE POLICY join_insert ON app.club_join_requests FOR INSERT WITH CHECK (student_id = auth.uid() AND app.can_read_institution(institution_id));
DROP POLICY IF EXISTS join_update ON app.club_join_requests;
CREATE POLICY join_update ON app.club_join_requests FOR UPDATE USING (app.can_manage_club(club_id) OR student_id = auth.uid());

-- CLUB ANNOUNCEMENTS
DROP POLICY IF EXISTS ann_select ON app.club_announcements;
CREATE POLICY ann_select ON app.club_announcements FOR SELECT USING (app.can_read_institution(institution_id));
DROP POLICY IF EXISTS ann_write ON app.club_announcements;
CREATE POLICY ann_write ON app.club_announcements FOR ALL USING (app.can_manage_club(club_id)) WITH CHECK (app.can_manage_club(club_id));

-- EVENTS
DROP POLICY IF EXISTS events_select ON app.events;
CREATE POLICY events_select ON app.events FOR SELECT USING (
  app.can_read_institution(institution_id) AND (status <> 'draft' OR app.can_manage_event(id))
);
DROP POLICY IF EXISTS events_insert ON app.events;
CREATE POLICY events_insert ON app.events FOR INSERT WITH CHECK (
  app.can_read_institution(institution_id) AND created_by = auth.uid()
  AND (app.can_admin_institution(institution_id) OR (club_id IS NOT NULL AND app.can_manage_club(club_id)))
);
DROP POLICY IF EXISTS events_update ON app.events;
CREATE POLICY events_update ON app.events FOR UPDATE USING (app.can_manage_event(id)) WITH CHECK (app.can_read_institution(institution_id));
DROP POLICY IF EXISTS events_delete ON app.events;
CREATE POLICY events_delete ON app.events FOR DELETE USING (app.can_admin_institution(institution_id) OR created_by = auth.uid());

-- Event approval guard: only institution admin or club mentor may approve/reject.
CREATE OR REPLACE FUNCTION app.guard_event_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = app, public AS $$
BEGIN
  IF NEW.status IN ('approved','rejected') AND OLD.status <> NEW.status THEN
    IF NOT (app.can_admin_institution(NEW.institution_id) OR app.is_club_mentor(NEW.club_id)) THEN
      RAISE EXCEPTION 'Only an institution admin or club mentor may approve/reject events';
    END IF;
    NEW.approved_by := auth.uid();
    NEW.approved_at := now();
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_guard_event_approval ON app.events;
CREATE TRIGGER trg_guard_event_approval
  BEFORE UPDATE OF status ON app.events
  FOR EACH ROW EXECUTE FUNCTION app.guard_event_approval();

-- REGISTRATIONS
DROP POLICY IF EXISTS reg_select ON app.event_registrations;
CREATE POLICY reg_select ON app.event_registrations FOR SELECT USING (student_id = auth.uid() OR app.can_scan_event(event_id));
DROP POLICY IF EXISTS reg_insert ON app.event_registrations;
CREATE POLICY reg_insert ON app.event_registrations FOR INSERT WITH CHECK (student_id = auth.uid() AND app.can_read_institution(institution_id));
DROP POLICY IF EXISTS reg_update ON app.event_registrations;
CREATE POLICY reg_update ON app.event_registrations FOR UPDATE USING (app.can_scan_event(event_id)) WITH CHECK (app.can_scan_event(event_id));
DROP POLICY IF EXISTS reg_delete ON app.event_registrations;
CREATE POLICY reg_delete ON app.event_registrations FOR DELETE USING (student_id = auth.uid() OR app.can_manage_event(event_id));

-- VOLUNTEERS
DROP POLICY IF EXISTS vol_select ON app.event_volunteers;
CREATE POLICY vol_select ON app.event_volunteers FOR SELECT USING (student_id = auth.uid() OR app.can_manage_event(event_id));
DROP POLICY IF EXISTS vol_insert ON app.event_volunteers;
CREATE POLICY vol_insert ON app.event_volunteers FOR INSERT WITH CHECK (app.can_manage_event(event_id));
DROP POLICY IF EXISTS vol_update ON app.event_volunteers;
CREATE POLICY vol_update ON app.event_volunteers FOR UPDATE USING (app.can_manage_event(event_id) OR student_id = auth.uid());
DROP POLICY IF EXISTS vol_delete ON app.event_volunteers;
CREATE POLICY vol_delete ON app.event_volunteers FOR DELETE USING (app.can_manage_event(event_id));

-- CERTIFICATES
DROP POLICY IF EXISTS cert_select ON app.certificates;
CREATE POLICY cert_select ON app.certificates FOR SELECT USING (student_id = auth.uid() OR app.can_manage_event(event_id));
DROP POLICY IF EXISTS cert_write ON app.certificates;
CREATE POLICY cert_write ON app.certificates FOR ALL USING (app.can_manage_event(event_id)) WITH CHECK (app.can_manage_event(event_id));

-- GALLERY
DROP POLICY IF EXISTS gallery_select ON app.event_gallery;
CREATE POLICY gallery_select ON app.event_gallery FOR SELECT USING (app.can_read_institution(institution_id));
DROP POLICY IF EXISTS gallery_write ON app.event_gallery;
CREATE POLICY gallery_write ON app.event_gallery FOR ALL
  USING (app.can_manage_event(event_id) OR uploaded_by = auth.uid())
  WITH CHECK (app.can_manage_event(event_id) OR uploaded_by = auth.uid());

-- FEEDBACK
DROP POLICY IF EXISTS feedback_select ON app.event_feedback;
CREATE POLICY feedback_select ON app.event_feedback FOR SELECT USING (student_id = auth.uid() OR app.can_manage_event(event_id));
DROP POLICY IF EXISTS feedback_insert ON app.event_feedback;
CREATE POLICY feedback_insert ON app.event_feedback FOR INSERT WITH CHECK (student_id = auth.uid() AND app.can_read_institution(institution_id));
DROP POLICY IF EXISTS feedback_update ON app.event_feedback;
CREATE POLICY feedback_update ON app.event_feedback FOR UPDATE USING (student_id = auth.uid());
