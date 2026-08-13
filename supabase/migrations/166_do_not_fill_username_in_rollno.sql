-- ============================================================================
-- CampusDex — Do Not Fill Username in Roll No (166)
-- ----------------------------------------------------------------------------
-- Fixes public.handle_new_user() trigger so roll_no remains NULL if not explicitly
-- provided by the user during signup, preventing username/email from being filled into roll_no.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_username      text;
  v_roll_no       text;
  v_base_username text;
  v_base_roll_no  text;
BEGIN
  -- Sanitize username and roll_no
  v_username := NULLIF(TRIM(LOWER(NEW.raw_user_meta_data->>'username')), '');
  v_roll_no  := NULLIF(TRIM(NEW.raw_user_meta_data->>'roll_no'), '');

  -- Fallback username if missing or empty
  IF v_username IS NULL THEN
    v_username := LOWER(REPLACE(COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), split_part(NEW.email, '@', 1)), ' ', '_'));
  END IF;

  -- DO NOT fallback roll_no to username or email prefix. Keep roll_no NULL if not supplied.
  v_base_username := v_username;

  -- Ensure username is unique across all profiles
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE username = v_username AND id <> NEW.id) LOOP
    v_username := v_base_username || '_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
  END LOOP;

  -- Ensure roll_no is unique across all profiles (only if roll_no is provided)
  IF v_roll_no IS NOT NULL THEN
    v_base_roll_no := v_roll_no;
    WHILE EXISTS (SELECT 1 FROM public.profiles WHERE roll_no = v_roll_no AND id <> NEW.id) LOOP
      v_roll_no := v_base_roll_no || '_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
    END LOOP;
  END IF;

  INSERT INTO public.profiles (
    id, username, full_name, roll_no, email, phone, department, avatar_url, batch, college, domain
  )
  VALUES (
    NEW.id,
    v_username,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), NEW.email),
    v_roll_no,
    NEW.email,
    NEW.raw_user_meta_data->>'mobile_number',
    NEW.raw_user_meta_data->>'department',
    NEW.raw_user_meta_data->>'avatar_url',
    NEW.raw_user_meta_data->>'batch',
    NEW.raw_user_meta_data->>'college',
    NEW.raw_user_meta_data->>'domain'
  )
  ON CONFLICT (id) DO UPDATE SET
    username   = EXCLUDED.username,
    full_name  = EXCLUDED.full_name,
    roll_no    = COALESCE(EXCLUDED.roll_no, public.profiles.roll_no),
    email      = EXCLUDED.email,
    phone      = COALESCE(EXCLUDED.phone, public.profiles.phone),
    department = COALESCE(EXCLUDED.department, public.profiles.department),
    batch      = COALESCE(EXCLUDED.batch, public.profiles.batch),
    college    = COALESCE(EXCLUDED.college, public.profiles.college),
    domain     = COALESCE(EXCLUDED.domain, public.profiles.domain);

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Never crash auth transactions
  RETURN NEW;
END;
$$;

-- Clean up existing profiles where roll_no was auto-filled with username
UPDATE public.profiles
SET roll_no = NULL
WHERE roll_no IS NOT NULL
  AND (roll_no = username OR LOWER(roll_no) = LOWER(username));
