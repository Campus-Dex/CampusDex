-- Drop the existing realtime publication if it exists
DROP PUBLICATION IF EXISTS supabase_realtime;

-- Recreate it for ALL tables, enabling realtime updates across the entire database automatically
CREATE PUBLICATION supabase_realtime FOR ALL TABLES;
