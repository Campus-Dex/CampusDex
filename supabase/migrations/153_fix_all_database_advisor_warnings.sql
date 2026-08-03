-- Migration 153: Fix All Database Advisor Warnings (Security & Performance)
-- 1. Fix Security Definer Views (leaderboard_department, leaderboard_volunteers)
-- 2. Fix mutable search_path on all custom functions in public and app schemas
-- 3. Revoke EXECUTE on internal/trigger SECURITY DEFINER functions from anon/PUBLIC roles
-- 4. Drop broad storage bucket listing SELECT policies
-- 5. Automatically create covering indexes on all unindexed foreign keys in public and app schemas
-- 6. Configure SECURITY INVOKER on safe helper functions and restrict anon access on RPCs

-- 1. Security Definer Views
ALTER VIEW IF EXISTS public.leaderboard_department SET (security_invoker = true);
ALTER VIEW IF EXISTS public.leaderboard_volunteers SET (security_invoker = true);

-- 2. Fix mutable search_path on all functions in public and app schemas
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN 
        SELECT p.oid::regprocedure AS func_signature
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname IN ('public', 'app')
          AND p.prokind = 'f'
    LOOP
        EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp;', r.func_signature);
    END LOOP;
END $$;

-- 3. Revoke EXECUTE on trigger functions from PUBLIC, anon, and authenticated roles
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN 
        SELECT p.oid::regprocedure AS func_signature
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = 'public'
          AND p.prorettype = 'trigger'::regtype
    LOOP
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated;', r.func_signature);
    END LOOP;
END $$;

-- 4. Drop broad listing SELECT policies on storage.objects for public buckets
DROP POLICY IF EXISTS "Avatar images are publicly accessible" ON storage.objects;
DROP POLICY IF EXISTS "Public read access to banners bucket" ON storage.objects;
DROP POLICY IF EXISTS "Club images are publicly accessible" ON storage.objects;
DROP POLICY IF EXISTS "Event images are publicly accessible" ON storage.objects;
DROP POLICY IF EXISTS "Public can view feed media" ON storage.objects;
DROP POLICY IF EXISTS "Post images are publicly accessible" ON storage.objects;

-- 5. Automatically create covering indexes for all unindexed foreign keys in public and app schemas
DO $$
DECLARE
    r RECORD;
    index_name TEXT;
BEGIN
    FOR r IN
        SELECT 
            c.conrelid::regclass AS table_name,
            c.conname AS fk_name,
            string_agg(att.attname, ', ') AS fk_columns,
            string_agg(att.attname, '_') AS col_suffix
        FROM pg_constraint c
        JOIN pg_attribute att ON att.attrelid = c.conrelid AND att.attnum = ANY(c.conkey)
        JOIN pg_namespace n ON n.oid = c.connamespace
        WHERE c.contype = 'f' 
          AND n.nspname IN ('public', 'app')
          AND NOT EXISTS (
              SELECT 1 FROM pg_index i
              WHERE i.indrelid = c.conrelid
                AND i.indkey[0:array_length(c.conkey, 1)-1] = c.conkey
          )
        GROUP BY c.conrelid, c.conname
    LOOP
        index_name := 'idx_' || regexp_replace(r.table_name::text, '^.*\.', '') || '_' || r.col_suffix || '_fk';
        IF length(index_name) > 63 THEN
            index_name := substring(index_name FROM 1 FOR 50) || '_' || substring(md5(index_name) FROM 1 FOR 8);
        END IF;
        
        BEGIN
            EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %s (%s);', index_name, r.table_name, r.fk_columns);
        EXCEPTION WHEN OTHERS THEN
            NULL;
        END;
    END LOOP;
END $$;

-- 6. Helper functions security hardening (SECURITY INVOKER)
ALTER FUNCTION public.is_channel_member(uuid, uuid) SECURITY INVOKER;
ALTER FUNCTION public.is_channel_moderator(uuid, uuid) SECURITY INVOKER;
ALTER FUNCTION public.is_community_admin(uuid, uuid) SECURITY INVOKER;
ALTER FUNCTION public.is_community_member(uuid, uuid) SECURITY INVOKER;
ALTER FUNCTION public.is_gvac_admin() SECURITY INVOKER;
ALTER FUNCTION public.is_gvac_allocated(uuid) SECURITY INVOKER;
ALTER FUNCTION public.is_gvac_coordinator(uuid) SECURITY INVOKER;
ALTER FUNCTION public.is_legacy_superadmin() SECURITY INVOKER;
ALTER FUNCTION public.has_role(text) SECURITY INVOKER;
ALTER FUNCTION public.resolve_institution(text) SECURITY INVOKER;
ALTER FUNCTION public.resolve_organization(text) SECURITY INVOKER;

REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

-- 7. Revoke EXECUTE from PUBLIC and anon on SECURITY DEFINER RPCs (grant to authenticated only)
REVOKE EXECUTE ON FUNCTION public.broadcast_notification(text, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.create_notification(uuid, text, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.sa_create_institution(uuid, text, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.sa_create_organization(text, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.sa_list_institutions(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.sa_list_organizations() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.sa_platform_stats() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.broadcast_notification(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_notification(uuid, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sa_create_institution(uuid, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sa_create_organization(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sa_list_institutions(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sa_list_organizations() TO authenticated;
GRANT EXECUTE ON FUNCTION public.sa_platform_stats() TO authenticated;
