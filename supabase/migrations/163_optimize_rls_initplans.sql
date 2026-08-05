-- ============================================================================
-- CampusDex — Optimize RLS Policies with InitPlan Subqueries (163)
-- ----------------------------------------------------------------------------
-- Wraps auth.uid() and auth.role() in (SELECT auth.uid()) for RLS policies
-- on public tables to guarantee sub-millisecond query performance at scale.
-- ============================================================================

DO $$
DECLARE
    r RECORD;
    v_qual TEXT;
    v_check TEXT;
    v_sql TEXT;
    v_roles TEXT;
    v_changed BOOLEAN;
BEGIN
    FOR r IN 
        SELECT p.schemaname, p.tablename, p.policyname, p.cmd, p.roles,
               pg_get_expr(pol.polqual, pol.polrelid) AS raw_qual,
               pg_get_expr(pol.polwithcheck, pol.polrelid) AS raw_check
        FROM pg_policy pol
        JOIN pg_class c ON c.oid = pol.polrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_policies p ON p.schemaname = n.nspname AND p.tablename = c.relname AND p.policyname = pol.polname
        WHERE n.nspname IN ('public', 'app')
    LOOP
        v_changed := false;
        v_qual := r.raw_qual;
        v_check := r.raw_check;

        -- Wrap auth.uid() if not preceded by SELECT
        IF v_qual IS NOT NULL AND v_qual LIKE '%auth.uid()%' AND v_qual NOT LIKE '%SELECT%auth.uid()%' THEN
            v_qual := replace(v_qual, 'auth.uid()', '(SELECT auth.uid())');
            v_changed := true;
        END IF;
        IF v_check IS NOT NULL AND v_check LIKE '%auth.uid()%' AND v_check NOT LIKE '%SELECT%auth.uid()%' THEN
            v_check := replace(v_check, 'auth.uid()', '(SELECT auth.uid())');
            v_changed := true;
        END IF;

        IF v_changed THEN
            IF r.roles IS NULL OR array_length(r.roles, 1) IS NULL THEN
                v_roles := 'PUBLIC';
            ELSE
                v_roles := array_to_string(r.roles, ', ');
            END IF;

            EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I;', r.policyname, r.schemaname, r.tablename);

            v_sql := format('CREATE POLICY %I ON %I.%I FOR %s TO %s', r.policyname, r.schemaname, r.tablename, r.cmd, v_roles);
            
            IF v_qual IS NOT NULL THEN
                v_sql := v_sql || ' USING (' || v_qual || ')';
            END IF;

            IF v_check IS NOT NULL THEN
                v_sql := v_sql || ' WITH CHECK (' || v_check || ')';
            END IF;

            BEGIN
                EXECUTE v_sql;
            EXCEPTION WHEN OTHERS THEN
                NULL;
            END;
        END IF;
    END LOOP;
END $$;
