-- Drop the verification protection trigger/function
DROP TRIGGER IF EXISTS trg_protect_certificate_verification ON public.certificates_external;
DROP FUNCTION IF EXISTS public.protect_certificate_verification();

-- Modify certificates_external to default verification_status to 'verified'
ALTER TABLE public.certificates_external ALTER COLUMN verification_status SET DEFAULT 'verified';

-- Update existing pending/rejected certificates to 'verified'
UPDATE public.certificates_external SET verification_status = 'verified' WHERE verification_status != 'verified';

-- Update the XP/Coin award trigger to run on INSERT as well
CREATE OR REPLACE FUNCTION public.award_xp_on_certificate_verified()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- If it's a new verified certificate, or an update that transitioned to verified
  IF (TG_OP = 'INSERT' AND NEW.verification_status = 'verified')
     OR (TG_OP = 'UPDATE' AND NEW.verification_status = 'verified' AND OLD.verification_status = 'pending') THEN
    PERFORM public.increment_xp(NEW.user_id, 30, 'Certificate Uploaded', 'certificate', NEW.id);
    PERFORM public.increment_cc(NEW.user_id, 15, 'Certificate Uploaded');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_award_xp_on_certificate_verified ON public.certificates_external;
CREATE TRIGGER trg_award_xp_on_certificate_verified
  AFTER INSERT OR UPDATE ON public.certificates_external
  FOR EACH ROW EXECUTE FUNCTION public.award_xp_on_certificate_verified();
