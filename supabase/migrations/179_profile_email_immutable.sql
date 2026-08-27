-- Email is set at registration and only an admin may change it.
--
-- The profile form disables the email input and `updateProfile` never writes
-- the field, but neither is a real boundary: the "Users can update own profile"
-- RLS policy has no WITH CHECK, so any signed-in user could PATCH
-- /rest/v1/profiles?id=eq.<self> with a new email straight from the browser.
--
-- `trg_protect_profile` is already the BEFORE UPDATE choke point every
-- non-admin write passes through, so email joins the columns it reverts.
-- Admin changes still work: `adminChangeUserEmail` writes with the service
-- role, where auth.uid() IS NULL takes the early return above.

CREATE OR REPLACE FUNCTION public.protect_profile_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  NEW.email             := OLD.email;
  NEW.xp_points         := OLD.xp_points;
  NEW.level             := OLD.level;
  NEW.is_verified       := OLD.is_verified;
  NEW.verification_type := OLD.verification_type;
  RETURN NEW;
END;
$function$;
