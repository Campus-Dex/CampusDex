-- ============================================================================
-- CampusDex — Fix certificate self-verification (132)
-- ----------------------------------------------------------------------------
-- Vulnerability (HIGH): external certificates could be self-verified.
--
--   The `certificates_external` UPDATE policy allows a user to update their OWN
--   row (`user_id = auth.uid()`), and the AFTER-UPDATE trigger
--   `on_certificate_verified` awards +30 XP and +15 coins whenever
--   `verification_status` transitions to 'verified'. Nothing stopped a user
--   from flipping their own row pending -> verified directly through the anon
--   client (or the un-guarded `verifyCertificate` server action), so any
--   student could:
--     * mint unlimited XP / coins (economy inflation, leaderboard fraud), and
--     * present unverified certificates as platform-verified.
--
-- Fix: a BEFORE INSERT/UPDATE trigger that freezes the verification columns for
-- everyone except admins / superadmins and trusted server-side writers
-- (service_role / SQL editor, where auth.uid() IS NULL). Non-admin inserts are
-- forced to 'pending'; non-admin updates cannot touch the verification columns
-- at all. This is the database-level counterpart to the app-layer admin guard
-- added to `verifyCertificate()`; either layer alone closes the hole, both give
-- defence in depth. Mirrors the pattern in 130 (protect_profile_columns) and
-- 100 (app.protect_user_privileged_columns).
--
-- Idempotent.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.protect_certificate_verification()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Trusted writers: service_role / SQL editor (auth.uid() IS NULL), admins,
  -- superadmins. They may set verification columns freely.
  IF auth.uid() IS NULL
     OR public.has_role('admin')
     OR public.has_role('superadmin') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Users cannot self-verify: freshly uploaded certificates are always
    -- pending and carry no verifier metadata.
    NEW.verification_status := 'pending';
    NEW.verified_by         := NULL;
    NEW.verified_at         := NULL;
    NEW.rejection_reason    := NULL;
  ELSE  -- UPDATE
    -- Verification columns are immutable on self-updates (users may still edit
    -- the descriptive fields of their own certificate).
    NEW.verification_status := OLD.verification_status;
    NEW.verified_by         := OLD.verified_by;
    NEW.verified_at         := OLD.verified_at;
    NEW.rejection_reason    := OLD.rejection_reason;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_certificate_verification ON public.certificates_external;
CREATE TRIGGER trg_protect_certificate_verification
  BEFORE INSERT OR UPDATE ON public.certificates_external
  FOR EACH ROW EXECUTE FUNCTION public.protect_certificate_verification();
