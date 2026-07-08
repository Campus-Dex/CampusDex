-- Add domain and domain_updated columns to profiles table
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS domain text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS domain_updated boolean DEFAULT false;

-- Update handle_new_user trigger function to copy 'domain' from auth metadata to profiles
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  INSERT INTO public.profiles (
    id, username, full_name, roll_no, email, phone, department, avatar_url, batch, college, domain
  )
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'username',
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    COALESCE(
      NEW.raw_user_meta_data->>'roll_no',
      LOWER(REPLACE(COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)), ' ', '_')) || '_' || substr(gen_random_uuid()::text, 1, 4)
    ),
    NEW.email,
    NEW.raw_user_meta_data->>'mobile_number',
    NEW.raw_user_meta_data->>'department',
    NEW.raw_user_meta_data->>'avatar_url',
    NEW.raw_user_meta_data->>'batch',
    NEW.raw_user_meta_data->>'college',
    NEW.raw_user_meta_data->>'domain'
  );
  RETURN NEW;
END;
$function$;
