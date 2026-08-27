-- Unconfirmed signups exist as full profile rows the moment auth.signUp runs,
-- so they leak into the leaderboard, search and the admin list before anyone
-- has proved they own the address. Both surfaces read public.profiles through
-- PostgREST and cannot join auth.users, so the flag has to live on profiles.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email_confirmed boolean NOT NULL DEFAULT false;

UPDATE public.profiles p
   SET email_confirmed = (u.email_confirmed_at IS NOT NULL)
  FROM auth.users u
 WHERE u.id = p.id
   AND p.email_confirmed <> (u.email_confirmed_at IS NOT NULL);

CREATE OR REPLACE FUNCTION public.sync_profile_email_confirmed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.profiles
     SET email_confirmed = (NEW.email_confirmed_at IS NOT NULL)
   WHERE id = NEW.id
     AND email_confirmed IS DISTINCT FROM (NEW.email_confirmed_at IS NOT NULL);
  RETURN NEW;
END;
$function$;

-- Named to sort after on_auth_user_created*, so the profiles row that
-- handle_new_user inserts already exists by the time this fires. Covers INSERT
-- too: admin-created accounts arrive with email_confirm already true.
DROP TRIGGER IF EXISTS on_auth_user_email_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_email_confirmed
  AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_email_confirmed();
