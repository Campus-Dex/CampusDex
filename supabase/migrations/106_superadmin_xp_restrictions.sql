-- Update public.increment_xp function to abort for superadmins
CREATE OR REPLACE FUNCTION public.increment_xp(
  target_user_id uuid,
  xp_amount integer,
  xp_reason text,
  xp_source_type text,
  xp_source_id uuid DEFAULT NULL::uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  target_role text;
BEGIN
  -- Check user role
  SELECT role INTO target_role FROM public.profiles WHERE id = target_user_id;

  -- Abort if Admin, Superadmin, or Faculty
  IF target_role IN ('admin', 'superadmin', 'faculty') THEN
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
  WHERE id = target_user_id;
END;
$$;
