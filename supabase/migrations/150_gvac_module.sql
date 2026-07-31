-- ===========================================================================
-- 150_gvac_module.sql — Gateway Value Added Courses (GVAC)
-- ---------------------------------------------------------------------------
-- GVAC is a *preference-then-allocation* module: students never enrol
-- directly. They rank exactly four courses, the window closes, and the
-- administration allocates seats manually (auto-allocation is an optional
-- tool for whoever is left over).
--
-- Load-bearing invariants enforced here, not in the app layer:
--   • a student has AT MOST ONE preference submission  (unique student_id)
--   • a student has AT MOST ONE allocation             (unique student_id)
--   • a submission holds exactly one course per rank   (unique + rank check)
--   • a course can never be over-allocated             (capacity trigger)
--   • gvac_courses.allocated_seats is derived, never client-written
-- ===========================================================================

-- ─── Helper predicates (SECURITY DEFINER so RLS never recurses) ────────────

-- has_role() matches a single role exactly, which silently excludes
-- superadmin from every staff check. GVAC uses its own predicate.
CREATE OR REPLACE FUNCTION public.is_gvac_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = (SELECT auth.uid()) AND role IN ('admin', 'superadmin')
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

/** True when the caller is the assigned faculty coordinator of the course. */
CREATE OR REPLACE FUNCTION public.is_gvac_coordinator(p_course_id uuid)
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.gvac_courses
    WHERE id = p_course_id AND faculty_coordinator_id = (SELECT auth.uid())
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

/** True when the caller holds a live allocation to the course. */
CREATE OR REPLACE FUNCTION public.is_gvac_allocated(p_course_id uuid)
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.gvac_allocations
    WHERE course_id = p_course_id
      AND student_id = (SELECT auth.uid())
      AND status IN ('allocated', 'completed')
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;


-- ─── 1. Settings (single row) ──────────────────────────────────────────────
-- The preference *window* is global: it decides whether the whole cohort may
-- still submit or edit. Per-course dates below are informational display.

CREATE TABLE IF NOT EXISTS public.gvac_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  academic_term text NOT NULL DEFAULT 'Current Term',
  preference_window_open boolean NOT NULL DEFAULT false,
  preference_opens_at timestamptz,
  preference_deadline timestamptz,
  required_preferences integer NOT NULL DEFAULT 4 CHECK (required_preferences BETWEEN 1 AND 10),
  allow_auto_allocation boolean NOT NULL DEFAULT true,
  allow_preference_edit boolean NOT NULL DEFAULT true,
  announcement text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.gvac_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

-- ─── 2. Courses ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.gvac_courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  title text NOT NULL,
  short_description text,
  description text,
  image_url text,
  image_file_id text,
  category text NOT NULL DEFAULT 'General',
  department text,
  duration_weeks integer NOT NULL DEFAULT 8 CHECK (duration_weeks > 0),
  schedule text,
  venue text,
  total_seats integer NOT NULL DEFAULT 0 CHECK (total_seats >= 0),
  -- Derived by gvac_sync_seats(); a direct client write is meaningless
  -- because every allocation change recomputes it from source.
  allocated_seats integer NOT NULL DEFAULT 0 CHECK (allocated_seats >= 0),
  faculty_coordinator_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  registration_start timestamptz,
  preference_deadline timestamptz,
  course_start_date date,
  course_end_date date,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'open', 'closed', 'allocating', 'active', 'completed', 'archived')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gvac_courses_status ON public.gvac_courses(status);
CREATE INDEX IF NOT EXISTS idx_gvac_courses_coordinator ON public.gvac_courses(faculty_coordinator_id);
CREATE INDEX IF NOT EXISTS idx_gvac_courses_category ON public.gvac_courses(category);

-- ─── 3. Preference submissions + ranked choices ────────────────────────────

CREATE TABLE IF NOT EXISTS public.gvac_preference_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  -- Snapshotted so a later profile edit can't rewrite history in the
  -- allocation queue the admin already reviewed.
  department text,
  semester text,
  batch text,
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('draft', 'submitted', 'under_review', 'allocated', 'waitlisted', 'rejected')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gvac_submissions_status ON public.gvac_preference_submissions(status);
CREATE INDEX IF NOT EXISTS idx_gvac_submissions_submitted ON public.gvac_preference_submissions(submitted_at DESC);

CREATE TABLE IF NOT EXISTS public.gvac_preference_choices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES public.gvac_preference_submissions(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.gvac_courses(id) ON DELETE CASCADE,
  rank integer NOT NULL CHECK (rank BETWEEN 1 AND 10),
  created_at timestamptz NOT NULL DEFAULT now(),
  -- One course per rank, and no course twice in the same submission.
  UNIQUE (submission_id, rank),
  UNIQUE (submission_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_gvac_choices_course ON public.gvac_preference_choices(course_id, rank);

-- ─── 4. Allocations ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.gvac_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_id uuid REFERENCES public.gvac_courses(id) ON DELETE SET NULL,
  allocation_type text NOT NULL DEFAULT 'manual'
    CHECK (allocation_type IN ('manual', 'auto', 'override')),
  -- Which of the student's own preferences this satisfied; NULL for an
  -- override (a course the student never asked for) or a waitlist.
  preference_rank integer CHECK (preference_rank BETWEEN 1 AND 10),
  reason text,
  status text NOT NULL DEFAULT 'allocated'
    CHECK (status IN ('allocated', 'waitlisted', 'rejected', 'completed', 'dropped')),
  allocated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  allocated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- An override is a discretionary act on the student's record: it must
  -- always carry a written justification.
  CONSTRAINT gvac_override_requires_reason
    CHECK (allocation_type <> 'override' OR (reason IS NOT NULL AND length(trim(reason)) > 0)),
  CONSTRAINT gvac_allocated_requires_course
    CHECK (status <> 'allocated' OR course_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_gvac_allocations_course ON public.gvac_allocations(course_id, status);
CREATE INDEX IF NOT EXISTS idx_gvac_allocations_status ON public.gvac_allocations(status);

-- ─── 5. Sessions & attendance ──────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.gvac_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.gvac_courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  session_date date NOT NULL,
  start_time time,
  end_time time,
  section text NOT NULL DEFAULT 'A',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, session_date, section, title)
);

CREATE INDEX IF NOT EXISTS idx_gvac_sessions_course_date ON public.gvac_sessions(course_id, session_date DESC);

CREATE TABLE IF NOT EXISTS public.gvac_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.gvac_sessions(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.gvac_courses(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'present'
    CHECK (status IN ('present', 'absent', 'late', 'excused')),
  marked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  marked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_gvac_attendance_student ON public.gvac_attendance(student_id, course_id);
CREATE INDEX IF NOT EXISTS idx_gvac_attendance_course ON public.gvac_attendance(course_id, status);

-- ─── 6. Resources ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.gvac_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.gvac_courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  resource_type text NOT NULL CHECK (resource_type IN ('pdf', 'ppt', 'video', 'link')),
  file_url text,
  file_id text,
  external_link text,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- Every resource must resolve to something openable.
  CONSTRAINT gvac_resource_has_target CHECK (file_url IS NOT NULL OR external_link IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_gvac_resources_course ON public.gvac_resources(course_id, created_at DESC);

-- ─── 7. Certificates ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.gvac_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.gvac_courses(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  certificate_url text,
  completion_date date NOT NULL DEFAULT CURRENT_DATE,
  issued_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_gvac_certificates_student ON public.gvac_certificates(student_id);

-- ===========================================================================
-- Triggers
-- ===========================================================================

CREATE OR REPLACE FUNCTION public.gvac_touch_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_gvac_courses_touch ON public.gvac_courses;
CREATE TRIGGER trg_gvac_courses_touch BEFORE UPDATE ON public.gvac_courses
  FOR EACH ROW EXECUTE FUNCTION public.gvac_touch_updated_at();

DROP TRIGGER IF EXISTS trg_gvac_submissions_touch ON public.gvac_preference_submissions;
CREATE TRIGGER trg_gvac_submissions_touch BEFORE UPDATE ON public.gvac_preference_submissions
  FOR EACH ROW EXECUTE FUNCTION public.gvac_touch_updated_at();

DROP TRIGGER IF EXISTS trg_gvac_allocations_touch ON public.gvac_allocations;
CREATE TRIGGER trg_gvac_allocations_touch BEFORE UPDATE ON public.gvac_allocations
  FOR EACH ROW EXECUTE FUNCTION public.gvac_touch_updated_at();

-- Capacity guard --------------------------------------------------------------
-- Runs BEFORE the write and locks the course row, so two admins allocating
-- the last seat at the same time serialize instead of both succeeding.
CREATE OR REPLACE FUNCTION public.gvac_guard_capacity()
RETURNS trigger AS $$
DECLARE
  v_total integer;
  v_used  integer;
BEGIN
  IF NEW.status <> 'allocated' OR NEW.course_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Re-allocating a student to the same course they already hold is a no-op
  -- for capacity; skip the check so metadata edits don't fail at full seats.
  -- OLD must be touched only inside the UPDATE branch: PL/pgSQL raises
  -- "record old is not assigned yet" if it appears anywhere in a condition
  -- evaluated during INSERT.
  IF TG_OP = 'UPDATE' THEN
    IF OLD.course_id = NEW.course_id AND OLD.status = 'allocated' THEN
      RETURN NEW;
    END IF;
  END IF;

  SELECT total_seats INTO v_total
  FROM public.gvac_courses WHERE id = NEW.course_id FOR UPDATE;

  SELECT count(*) INTO v_used
  FROM public.gvac_allocations
  WHERE course_id = NEW.course_id
    AND status IN ('allocated', 'completed')
    AND student_id <> NEW.student_id;

  IF v_used >= COALESCE(v_total, 0) THEN
    RAISE EXCEPTION 'GVAC_COURSE_FULL'
      USING HINT = 'No seats remain in the selected course.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_gvac_guard_capacity ON public.gvac_allocations;
CREATE TRIGGER trg_gvac_guard_capacity BEFORE INSERT OR UPDATE ON public.gvac_allocations
  FOR EACH ROW EXECUTE FUNCTION public.gvac_guard_capacity();

-- Denormalised seat counter ---------------------------------------------------
CREATE OR REPLACE FUNCTION public.gvac_sync_seats()
RETURNS trigger AS $$
DECLARE
  v_old uuid;
  v_new uuid;
BEGIN
  -- OLD/NEW are read inside their own branches only; PL/pgSQL errors on an
  -- unassigned record (OLD during INSERT, NEW during DELETE) even when the
  -- surrounding condition is false.
  IF TG_OP <> 'INSERT' THEN v_old := OLD.course_id; END IF;
  IF TG_OP <> 'DELETE' THEN v_new := NEW.course_id; END IF;

  -- Moving a student touches two courses, an insert/delete only one. `IN`
  -- ignores the NULL slot and dedupes when both ids are the same course.
  UPDATE public.gvac_courses c
  SET allocated_seats = (
    SELECT count(*) FROM public.gvac_allocations a
    WHERE a.course_id = c.id AND a.status IN ('allocated', 'completed')
  )
  WHERE c.id IN (v_old, v_new);

  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_gvac_sync_seats ON public.gvac_allocations;
CREATE TRIGGER trg_gvac_sync_seats AFTER INSERT OR UPDATE OR DELETE ON public.gvac_allocations
  FOR EACH ROW EXECUTE FUNCTION public.gvac_sync_seats();

-- Keep the submission status in step with the allocation outcome so the
-- request queue and the student dashboard never disagree.
CREATE OR REPLACE FUNCTION public.gvac_sync_submission_status()
RETURNS trigger AS $$
BEGIN
  UPDATE public.gvac_preference_submissions
  SET status = CASE NEW.status
                 WHEN 'allocated'  THEN 'allocated'
                 WHEN 'completed'  THEN 'allocated'
                 WHEN 'waitlisted' THEN 'waitlisted'
                 WHEN 'rejected'   THEN 'rejected'
                 ELSE 'under_review'
               END
  WHERE student_id = NEW.student_id;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_gvac_sync_submission ON public.gvac_allocations;
CREATE TRIGGER trg_gvac_sync_submission AFTER INSERT OR UPDATE OF status, course_id ON public.gvac_allocations
  FOR EACH ROW EXECUTE FUNCTION public.gvac_sync_submission_status();

-- ===========================================================================
-- Notifications
-- ===========================================================================

-- The original CHECK enumerated a closed set of types; widen it for GVAC.
-- The constraint is located by what it constrains rather than by name: this
-- database has had migrations applied out of band, so the auto-generated name
-- cannot be assumed. Dropping the wrong one would silently let GVAC inserts
-- fail the old enum, so the search is scoped to CHECKs on `notifications.type`.
DO $$
DECLARE
  v_name text;
BEGIN
  FOR v_name IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'notifications'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%type%'
  LOOP
    EXECUTE format('ALTER TABLE public.notifications DROP CONSTRAINT %I', v_name);
  END LOOP;
END $$;

ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check CHECK (
  type IN (
    'like', 'comment', 'club_invite', 'club_application', 'event_reminder',
    'announcement', 'certificate',
    'gvac_window', 'gvac_preference', 'gvac_allocation', 'gvac_attendance',
    'gvac_resource', 'gvac_certificate', 'gvac_reminder'
  )
);

CREATE OR REPLACE FUNCTION public.gvac_notify_allocation()
RETURNS trigger AS $$
DECLARE
  v_course text;
BEGIN
  -- Nested so OLD is only referenced on UPDATE (see gvac_sync_seats).
  IF TG_OP = 'UPDATE' THEN
    -- A metadata-only edit (reason, rank) is not worth a notification.
    IF OLD.course_id IS NOT DISTINCT FROM NEW.course_id AND OLD.status = NEW.status THEN
      RETURN NULL;
    END IF;
  END IF;

  SELECT title INTO v_course FROM public.gvac_courses WHERE id = NEW.course_id;

  INSERT INTO public.notifications (user_id, type, title, message, link)
  VALUES (
    NEW.student_id,
    'gvac_allocation',
    CASE NEW.status
      WHEN 'waitlisted' THEN 'You have been waitlisted'
      WHEN 'rejected'   THEN 'GVAC request update'
      WHEN 'completed'  THEN 'Course completed'
      ELSE CASE WHEN TG_OP = 'UPDATE' THEN 'Your GVAC course has changed' ELSE 'Course allocated' END
    END,
    CASE NEW.status
      WHEN 'waitlisted' THEN 'No seat was available in your preferences. You are on the waitlist.'
      WHEN 'rejected'   THEN 'Your GVAC preference request was not approved. Contact the GVAC office.'
      ELSE COALESCE(v_course, 'A course') || ' has been allocated to you.'
    END,
    '/gvac/my-courses'
  );
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_gvac_notify_allocation ON public.gvac_allocations;
CREATE TRIGGER trg_gvac_notify_allocation AFTER INSERT OR UPDATE ON public.gvac_allocations
  FOR EACH ROW EXECUTE FUNCTION public.gvac_notify_allocation();

CREATE OR REPLACE FUNCTION public.gvac_notify_resource()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, message, link)
  SELECT a.student_id, 'gvac_resource', 'New course resource',
         NEW.title || ' has been uploaded to your GVAC course.', '/gvac/resources'
  FROM public.gvac_allocations a
  WHERE a.course_id = NEW.course_id AND a.status = 'allocated';
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_gvac_notify_resource ON public.gvac_resources;
CREATE TRIGGER trg_gvac_notify_resource AFTER INSERT ON public.gvac_resources
  FOR EACH ROW EXECUTE FUNCTION public.gvac_notify_resource();

CREATE OR REPLACE FUNCTION public.gvac_notify_certificate()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, message, link)
  VALUES (NEW.student_id, 'gvac_certificate', 'Certificate available',
          'Your GVAC completion certificate is ready to download.', '/gvac/certificates');
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_gvac_notify_certificate ON public.gvac_certificates;
CREATE TRIGGER trg_gvac_notify_certificate AFTER INSERT ON public.gvac_certificates
  FOR EACH ROW EXECUTE FUNCTION public.gvac_notify_certificate();

-- ===========================================================================
-- Auto allocation (optional administrative tool)
-- ---------------------------------------------------------------------------
-- Walks preference 1 → 4 for every *unallocated* submission, oldest first, and
-- takes the first preference with a free seat. Anyone who fits nowhere is
-- waitlisted. Runs in one transaction so a mid-run failure allocates nobody.
-- ===========================================================================

CREATE OR REPLACE FUNCTION public.gvac_auto_allocate(p_actor uuid)
RETURNS TABLE (allocated integer, waitlisted integer) AS $$
DECLARE
  v_sub       record;
  v_choice    record;
  v_allocated integer := 0;
  v_waitlist  integer := 0;
  v_placed    boolean;
BEGIN
  IF NOT public.is_gvac_admin() THEN
    RAISE EXCEPTION 'GVAC_FORBIDDEN' USING HINT = 'Only administrators may auto-allocate.';
  END IF;

  FOR v_sub IN
    SELECT s.id, s.student_id
    FROM public.gvac_preference_submissions s
    LEFT JOIN public.gvac_allocations a ON a.student_id = s.student_id
    WHERE s.status <> 'draft' AND a.id IS NULL
    ORDER BY s.submitted_at ASC
  LOOP
    v_placed := false;

    FOR v_choice IN
      SELECT c.course_id, c.rank
      FROM public.gvac_preference_choices c
      JOIN public.gvac_courses co ON co.id = c.course_id
      WHERE c.submission_id = v_sub.id
        AND co.status NOT IN ('draft', 'archived', 'completed')
      ORDER BY c.rank ASC
    LOOP
      BEGIN
        INSERT INTO public.gvac_allocations
          (student_id, course_id, allocation_type, preference_rank, status, allocated_by, reason)
        VALUES
          (v_sub.student_id, v_choice.course_id, 'auto', v_choice.rank, 'allocated', p_actor,
           'Auto-allocated from preference ' || v_choice.rank);
        v_placed := true;
        v_allocated := v_allocated + 1;
        EXIT;
      EXCEPTION WHEN OTHERS THEN
        -- Course full (or otherwise unavailable). The failed INSERT is rolled
        -- back with this subtransaction and the loop moves to the next
        -- preference instead of aborting the whole run.
        NULL;
      END;
    END LOOP;

    IF NOT v_placed THEN
      INSERT INTO public.gvac_allocations
        (student_id, course_id, allocation_type, status, allocated_by, reason)
      VALUES (v_sub.student_id, NULL, 'auto', 'waitlisted', p_actor,
              'No seats available in any submitted preference')
      ON CONFLICT (student_id) DO NOTHING;
      v_waitlist := v_waitlist + 1;
    END IF;
  END LOOP;

  RETURN QUERY SELECT v_allocated, v_waitlist;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ===========================================================================
-- Row Level Security
-- ===========================================================================

ALTER TABLE public.gvac_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gvac_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gvac_preference_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gvac_preference_choices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gvac_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gvac_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gvac_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gvac_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gvac_certificates ENABLE ROW LEVEL SECURITY;

-- Settings: readable by all signed-in users, writable by admins only.
DROP POLICY IF EXISTS "gvac settings readable" ON public.gvac_settings;
CREATE POLICY "gvac settings readable" ON public.gvac_settings
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "gvac settings admin write" ON public.gvac_settings;
CREATE POLICY "gvac settings admin write" ON public.gvac_settings
  FOR UPDATE TO authenticated USING (public.is_gvac_admin()) WITH CHECK (public.is_gvac_admin());

-- Courses: drafts stay private to staff.
DROP POLICY IF EXISTS "gvac courses readable" ON public.gvac_courses;
CREATE POLICY "gvac courses readable" ON public.gvac_courses
  FOR SELECT TO authenticated
  USING (status <> 'draft' OR public.is_gvac_admin() OR faculty_coordinator_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "gvac courses admin manage" ON public.gvac_courses;
CREATE POLICY "gvac courses admin manage" ON public.gvac_courses
  FOR ALL TO authenticated USING (public.is_gvac_admin()) WITH CHECK (public.is_gvac_admin());

-- Submissions: a student owns exactly their own row; staff read everything.
DROP POLICY IF EXISTS "gvac submissions own read" ON public.gvac_preference_submissions;
CREATE POLICY "gvac submissions own read" ON public.gvac_preference_submissions
  FOR SELECT TO authenticated
  USING (student_id = (SELECT auth.uid()) OR public.is_gvac_admin() OR public.has_role('faculty'));

DROP POLICY IF EXISTS "gvac submissions own insert" ON public.gvac_preference_submissions;
CREATE POLICY "gvac submissions own insert" ON public.gvac_preference_submissions
  FOR INSERT TO authenticated WITH CHECK (student_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "gvac submissions own update" ON public.gvac_preference_submissions;
CREATE POLICY "gvac submissions own update" ON public.gvac_preference_submissions
  FOR UPDATE TO authenticated
  USING (student_id = (SELECT auth.uid()) OR public.is_gvac_admin())
  WITH CHECK (student_id = (SELECT auth.uid()) OR public.is_gvac_admin());

DROP POLICY IF EXISTS "gvac submissions admin delete" ON public.gvac_preference_submissions;
CREATE POLICY "gvac submissions admin delete" ON public.gvac_preference_submissions
  FOR DELETE TO authenticated USING (public.is_gvac_admin());

-- Choices inherit the submission's ownership.
DROP POLICY IF EXISTS "gvac choices read" ON public.gvac_preference_choices;
CREATE POLICY "gvac choices read" ON public.gvac_preference_choices
  FOR SELECT TO authenticated USING (
    public.is_gvac_admin() OR public.has_role('faculty') OR EXISTS (
      SELECT 1 FROM public.gvac_preference_submissions s
      WHERE s.id = submission_id AND s.student_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "gvac choices own write" ON public.gvac_preference_choices;
CREATE POLICY "gvac choices own write" ON public.gvac_preference_choices
  FOR ALL TO authenticated USING (
    public.is_gvac_admin() OR EXISTS (
      SELECT 1 FROM public.gvac_preference_submissions s
      WHERE s.id = submission_id AND s.student_id = (SELECT auth.uid())
    )
  ) WITH CHECK (
    public.is_gvac_admin() OR EXISTS (
      SELECT 1 FROM public.gvac_preference_submissions s
      WHERE s.id = submission_id AND s.student_id = (SELECT auth.uid())
    )
  );

-- Allocations: students read their own; only admins write. Faculty see the
-- roster of the courses they coordinate.
DROP POLICY IF EXISTS "gvac allocations read" ON public.gvac_allocations;
CREATE POLICY "gvac allocations read" ON public.gvac_allocations
  FOR SELECT TO authenticated USING (
    student_id = (SELECT auth.uid())
    OR public.is_gvac_admin()
    OR (course_id IS NOT NULL AND public.is_gvac_coordinator(course_id))
  );

DROP POLICY IF EXISTS "gvac allocations admin manage" ON public.gvac_allocations;
CREATE POLICY "gvac allocations admin manage" ON public.gvac_allocations
  FOR ALL TO authenticated USING (public.is_gvac_admin()) WITH CHECK (public.is_gvac_admin());

-- Sessions & attendance: coordinator writes, allocated student reads own.
DROP POLICY IF EXISTS "gvac sessions read" ON public.gvac_sessions;
CREATE POLICY "gvac sessions read" ON public.gvac_sessions
  FOR SELECT TO authenticated USING (
    public.is_gvac_admin() OR public.is_gvac_coordinator(course_id) OR public.is_gvac_allocated(course_id)
  );

DROP POLICY IF EXISTS "gvac sessions staff manage" ON public.gvac_sessions;
CREATE POLICY "gvac sessions staff manage" ON public.gvac_sessions
  FOR ALL TO authenticated
  USING (public.is_gvac_admin() OR public.is_gvac_coordinator(course_id))
  WITH CHECK (public.is_gvac_admin() OR public.is_gvac_coordinator(course_id));

DROP POLICY IF EXISTS "gvac attendance read" ON public.gvac_attendance;
CREATE POLICY "gvac attendance read" ON public.gvac_attendance
  FOR SELECT TO authenticated USING (
    student_id = (SELECT auth.uid()) OR public.is_gvac_admin() OR public.is_gvac_coordinator(course_id)
  );

-- Students are read-only on attendance, by design.
DROP POLICY IF EXISTS "gvac attendance staff manage" ON public.gvac_attendance;
CREATE POLICY "gvac attendance staff manage" ON public.gvac_attendance
  FOR ALL TO authenticated
  USING (public.is_gvac_admin() OR public.is_gvac_coordinator(course_id))
  WITH CHECK (public.is_gvac_admin() OR public.is_gvac_coordinator(course_id));

-- Resources: visible only once a student actually holds the course.
DROP POLICY IF EXISTS "gvac resources read" ON public.gvac_resources;
CREATE POLICY "gvac resources read" ON public.gvac_resources
  FOR SELECT TO authenticated USING (
    public.is_gvac_admin() OR public.is_gvac_coordinator(course_id) OR public.is_gvac_allocated(course_id)
  );

DROP POLICY IF EXISTS "gvac resources staff manage" ON public.gvac_resources;
CREATE POLICY "gvac resources staff manage" ON public.gvac_resources
  FOR ALL TO authenticated
  USING (public.is_gvac_admin() OR public.is_gvac_coordinator(course_id))
  WITH CHECK (public.is_gvac_admin() OR public.is_gvac_coordinator(course_id));

DROP POLICY IF EXISTS "gvac certificates read" ON public.gvac_certificates;
CREATE POLICY "gvac certificates read" ON public.gvac_certificates
  FOR SELECT TO authenticated USING (
    student_id = (SELECT auth.uid()) OR public.is_gvac_admin() OR public.is_gvac_coordinator(course_id)
  );

DROP POLICY IF EXISTS "gvac certificates staff manage" ON public.gvac_certificates;
CREATE POLICY "gvac certificates staff manage" ON public.gvac_certificates
  FOR ALL TO authenticated
  USING (public.is_gvac_admin() OR public.is_gvac_coordinator(course_id))
  WITH CHECK (public.is_gvac_admin() OR public.is_gvac_coordinator(course_id));

-- ===========================================================================
-- Function privileges — follow 058_fix_security_vulnerabilities.sql: nothing
-- executable by PUBLIC, RPCs granted to authenticated only.
-- ===========================================================================

REVOKE EXECUTE ON FUNCTION public.is_gvac_admin() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_gvac_coordinator(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_gvac_allocated(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.gvac_auto_allocate(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.gvac_touch_updated_at() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.gvac_guard_capacity() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.gvac_sync_seats() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.gvac_sync_submission_status() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.gvac_notify_allocation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.gvac_notify_resource() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.gvac_notify_certificate() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_gvac_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_gvac_coordinator(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_gvac_allocated(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gvac_auto_allocate(uuid) TO authenticated;
