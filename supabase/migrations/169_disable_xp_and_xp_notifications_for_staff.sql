-- ============================================================================
-- Migration 169: Disable EXP & EXP Notifications for Faculty and Administrators
-- ----------------------------------------------------------------------------
-- Ensures faculty and administrators (admin, superadmin, super_admin, 
-- organization_admin, institution_admin, faculty) cannot accumulate XP, rank 
-- tiers, levels, or coins from any action, and never receive XP/gamification 
-- notifications.
-- ============================================================================

-- 1. Update public.increment_xp to strictly block faculty & all admin roles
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
  new_xp integer;
BEGIN
  PERFORM set_config('app.trusted_write', 'on', true); -- transaction-local

  -- Check user role
  SELECT role INTO target_role FROM public.profiles WHERE id = target_user_id;

  -- Abort for all staff, admin, and faculty roles
  IF target_role IS NULL 
     OR target_role IN ('admin', 'superadmin', 'super_admin', 'organization_admin', 'institution_admin', 'faculty')
     OR target_role ILIKE '%admin%' THEN
    RETURN;
  END IF;

  -- Insert XP transaction
  INSERT INTO public.xp_transactions (user_id, amount, reason, source_type, source_id)
  VALUES (target_user_id, xp_amount, xp_reason, xp_source_type, xp_source_id);

  -- Update user XP, level, and rank
  UPDATE public.profiles
  SET xp_points = xp_points + xp_amount,
      level = public.calculate_level(xp_points + xp_amount),
      rank_tier = public.calculate_rank_tier(xp_points + xp_amount),
      updated_at = now()
  WHERE id = target_user_id
  RETURNING xp_points INTO new_xp;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Update public.increment_cc to strictly block faculty & all admin roles
CREATE OR REPLACE FUNCTION public.increment_cc(
  target_user_id uuid,
  cc_amount integer,
  cc_reason text
)
RETURNS void AS $$
DECLARE
  target_role text;
BEGIN
  -- Check user role
  SELECT role INTO target_role FROM public.profiles WHERE id = target_user_id;
  
  -- Abort for all staff, admin, and faculty roles
  IF target_role IS NULL 
     OR target_role IN ('admin', 'superadmin', 'super_admin', 'organization_admin', 'institution_admin', 'faculty')
     OR target_role ILIKE '%admin%' THEN
    RETURN;
  END IF;

  -- Ensure wallet exists
  INSERT INTO public.wallets (user_id, balance) VALUES (target_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  -- Insert Coin transaction
  INSERT INTO public.coin_transactions (user_id, amount, reason)
  VALUES (target_user_id, cc_amount, cc_reason);

  -- Update Wallet Balance
  UPDATE public.wallets
  SET balance = balance + cc_amount,
      updated_at = now()
  WHERE user_id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Update public.create_notification to filter out XP/gamification alerts for staff
CREATE OR REPLACE FUNCTION public.create_notification(
  p_user_id uuid, p_type text, p_title text, p_message text, p_link text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  -- Check recipient's role
  SELECT role INTO v_role FROM public.profiles WHERE id = p_user_id;

  -- Block any XP / gamification / level-up / coin / streak notifications for faculty and admins
  IF v_role IS NOT NULL AND (
     v_role IN ('admin', 'superadmin', 'super_admin', 'organization_admin', 'institution_admin', 'faculty')
     OR v_role ILIKE '%admin%'
  ) THEN
    IF p_type IN ('xp', 'gamification', 'level_up', 'level', 'badge', 'streak', 'coins', 'reward')
       OR p_title ILIKE '%xp%'
       OR p_title ILIKE '%level up%'
       OR p_title ILIKE '%exp%'
       OR p_title ILIKE '%campus coin%'
       OR p_message ILIKE '%xp%'
       OR p_message ILIKE '%level up%'
       OR p_message ILIKE '%earned % exp%'
       OR p_message ILIKE '%gained % exp%'
       OR p_message ILIKE '%streak%' THEN
      RETURN;
    END IF;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, message, link)
  VALUES (p_user_id, p_type, p_title, p_message, p_link);
END;
$$;

-- 4. Update public.broadcast_notification to omit staff from XP broadcast alerts
CREATE OR REPLACE FUNCTION public.broadcast_notification(
  p_type text, p_title text, p_message text, p_link text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_role text;
BEGIN
  SELECT role INTO v_role FROM public.profiles WHERE id = auth.uid();
  IF v_role IS NULL OR v_role NOT IN ('admin', 'superadmin', 'super_admin', 'faculty', 'club_leader') THEN
    RAISE EXCEPTION 'Not authorized to broadcast';
  END IF;

  INSERT INTO public.notifications (user_id, type, title, message, link)
  SELECT id, p_type, p_title, p_message, p_link
  FROM public.profiles 
  WHERE id <> auth.uid()
    AND (
      -- If notification is about XP / gamification, exclude faculty and admins
      NOT (
        p_type IN ('xp', 'gamification', 'level_up', 'level', 'badge', 'streak', 'coins', 'reward')
        OR p_title ILIKE '%xp%'
        OR p_title ILIKE '%level up%'
        OR p_title ILIKE '%exp%'
        OR p_message ILIKE '%xp%'
        OR p_message ILIKE '%level up%'
        OR p_message ILIKE '%streak%'
      )
      OR (
        role NOT IN ('admin', 'superadmin', 'super_admin', 'organization_admin', 'institution_admin', 'faculty')
        AND role NOT ILIKE '%admin%'
      )
    );
END;
$$;

-- 5. Update profile column protection to keep staff XP permanently 0
CREATE OR REPLACE FUNCTION public.protect_profile_columns()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- If user role is staff/faculty/admin, enforce XP=0, Level=1, rank_tier=bronze
  IF NEW.role IN ('admin', 'superadmin', 'super_admin', 'organization_admin', 'institution_admin', 'faculty')
     OR NEW.role ILIKE '%admin%' THEN
    NEW.xp_points := 0;
    NEW.level := 1;
    NEW.rank_tier := 'bronze';
  END IF;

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

-- 6. Permissions grant
GRANT EXECUTE ON FUNCTION public.increment_xp(uuid, integer, text, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_cc(uuid, integer, text)              TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_notification(uuid, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.broadcast_notification(text, text, text, text)     TO authenticated, service_role;

-- 7. Data Cleanup: Reset XP & levels for all faculty and admins
UPDATE public.profiles
SET xp_points = 0, level = 1, rank_tier = 'bronze', updated_at = now()
WHERE role IN ('admin', 'superadmin', 'super_admin', 'organization_admin', 'institution_admin', 'faculty')
   OR role ILIKE '%admin%';

-- Prune historical xp_transactions for staff
DELETE FROM public.xp_transactions
WHERE user_id IN (
  SELECT id FROM public.profiles
  WHERE role IN ('admin', 'superadmin', 'super_admin', 'organization_admin', 'institution_admin', 'faculty')
     OR role ILIKE '%admin%'
);

-- Prune any past XP/gamification notifications for staff
DELETE FROM public.notifications
WHERE user_id IN (
  SELECT id FROM public.profiles
  WHERE role IN ('admin', 'superadmin', 'super_admin', 'organization_admin', 'institution_admin', 'faculty')
     OR role ILIKE '%admin%'
) AND (
  type IN ('xp', 'gamification', 'level_up', 'level', 'badge', 'streak')
  OR title ILIKE '%xp%'
  OR title ILIKE '%level up%'
  OR title ILIKE '%exp%'
  OR message ILIKE '%xp%'
  OR message ILIKE '%level up%'
);
