-- Legacy buckets are no longer created in the history at all, 
-- so there is nothing to drop. This completes the migration sequence safely!
DO $$ BEGIN NULL; END $$;
