-- ============================================================================
-- CampusDex — Security Hardening (130)
-- ----------------------------------------------------------------------------
-- Closes vulnerabilities found in the security review:
--   1. CRITICAL — self privilege escalation via profiles UPDATE (no column guard)
--   2. HIGH     — anonymous read of profiles PII
--   3. HIGH/MED — notification spoofing (WITH CHECK true)
--   4. MED      — coin self-credit + audit-log spoofing
-- Idempotent.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CRITICAL: freeze privileged profile columns on non-admin self-updates.
--    RLS lets a user update their OWN profile row; without this a student could
--    call the public anon client directly and set role='admin', is_verified,
--    xp_points, etc. Legitimate XP writes flow through increment_xp() which
--    sets a transaction-local trusted flag so the trigger allows them.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_columns()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- service_role / SQL editor, admins, or a trusted SECURITY DEFINER writer.
  IF auth.uid() IS NULL
     OR public.has_role('admin')
     OR public.has_role('superadmin')
     OR current_setting('app.trusted_write', true) = 'on' THEN
    RETURN NEW;
  END IF;

  -- Everyone else: security- and economy-sensitive columns are immutable.
  NEW.role              := OLD.role;
  NEW.xp_points         := OLD.xp_points;
  NEW.level             := OLD.level;
  NEW.is_verified       := OLD.is_verified;
  NEW.verification_type := OLD.verification_type;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile ON public.profiles;
CREATE TRIGGER trg_protect_profile
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_columns();

-- Re-declare increment_xp to mark its profile write as trusted (body unchanged
-- otherwise). Coins live in wallets/coin_transactions, so increment_cc does not
-- touch profiles and needs no flag.
CREATE OR REPLACE FUNCTION public.increment_xp(
  target_user_id uuid,
  xp_amount integer,
  xp_reason text,
  xp_source_type text,
  xp_source_id uuid DEFAULT NULL
)
RETURNS void AS $$
DECLARE
  target_role text;
BEGIN
  PERFORM set_config('app.trusted_write', 'on', true); -- transaction-local

  SELECT role INTO target_role FROM public.profiles WHERE id = target_user_id;
  IF target_role IN ('admin', 'faculty') THEN
    RETURN;
  END IF;

  INSERT INTO public.xp_transactions (user_id, amount, reason, source_type, source_id)
  VALUES (target_user_id, xp_amount, xp_reason, xp_source_type, xp_source_id);

  UPDATE public.profiles
  SET xp_points = xp_points + xp_amount,
      level = public.calculate_level(xp_points + xp_amount),
      updated_at = now()
  WHERE id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ----------------------------------------------------------------------------
-- 2. HIGH: profiles are no longer world-readable. Require authentication and
--    revoke the anon table grant so PII (email/phone) can't be scraped.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Anyone can view profiles" ON public.profiles;
DROP POLICY IF EXISTS "Authenticated can view profiles" ON public.profiles;
CREATE POLICY "Authenticated can view profiles" ON public.profiles
  FOR SELECT USING ((SELECT auth.uid()) IS NOT NULL);
REVOKE SELECT ON public.profiles FROM anon;

-- ----------------------------------------------------------------------------
-- 3. HIGH/MED: notifications can only be created through SECURITY DEFINER
--    functions — direct table inserts (spoofing/spam) are denied. Broadcasts
--    are restricted to staff.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_notification(
  p_user_id uuid, p_type text, p_title text, p_message text, p_link text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  INSERT INTO public.notifications (user_id, type, title, message, link)
  VALUES (p_user_id, p_type, p_title, p_message, p_link);
END;
$$;

CREATE OR REPLACE FUNCTION public.broadcast_notification(
  p_type text, p_title text, p_message text, p_link text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_role text;
BEGIN
  SELECT role INTO v_role FROM public.profiles WHERE id = auth.uid();
  IF v_role IS NULL OR v_role NOT IN ('admin', 'superadmin', 'faculty', 'club_leader') THEN
    RAISE EXCEPTION 'Not authorized to broadcast';
  END IF;
  INSERT INTO public.notifications (user_id, type, title, message, link)
  SELECT id, p_type, p_title, p_message, p_link
  FROM public.profiles WHERE id <> auth.uid();
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_notification(uuid, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.broadcast_notification(text, text, text, text)     TO authenticated, service_role;

-- Deny direct client inserts (definer functions above bypass RLS).
DROP POLICY IF EXISTS "Auth users can insert notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can insert notifications" ON public.notifications;

-- ----------------------------------------------------------------------------
-- 4. MED: coin transactions come only from increment_cc (SECURITY DEFINER) or
--    admins — never a self-serve client insert. Audit logs require auth.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Admins can insert coin tx" ON public.coin_transactions;
CREATE POLICY "Admins can insert coin tx" ON public.coin_transactions
  FOR INSERT WITH CHECK (public.has_role('admin'));

DROP POLICY IF EXISTS "System can insert audit logs" ON public.audit_logs;
CREATE POLICY "Authenticated can insert audit logs" ON public.audit_logs
  FOR INSERT WITH CHECK ((SELECT auth.uid()) IS NOT NULL);
