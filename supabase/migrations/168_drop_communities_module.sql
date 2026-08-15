-- Migration 168: Remove the Communities module entirely
--
-- DESTRUCTIVE. This permanently deletes all community data (communities,
-- memberships, channels, messages, reactions, polls, read receipts).
-- Take a backup before running.
--
-- Scope guard: this migration touches ONLY community-owned objects, plus the
-- four triggers that other tables use to *push into* communities. No column,
-- constraint, policy or row on clubs, club_members, events,
-- event_registrations, profiles or posts is modified.
--
-- Order matters. The triggers below live on clubs/events tables and INSERT
-- into communities. If the tables are dropped while the triggers remain,
-- creating a club, joining a club, publishing an event and registering for an
-- event all start failing with "relation does not exist". Triggers first.

-- ---------------------------------------------------------------------------
-- 1. Triggers on OTHER tables that write into communities (added by 048/133)
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS on_club_created      ON public.clubs;
DROP TRIGGER IF EXISTS on_club_joined       ON public.club_members;
DROP TRIGGER IF EXISTS on_event_published   ON public.events;
DROP TRIGGER IF EXISTS on_event_registration ON public.event_registrations;

-- Safety net for schema drift: catch any hand-added trigger (not present in
-- this migrations folder) whose function body still references communities.
-- Without this, an untracked trigger would break club/event writes after the
-- tables go. Runs before the DROP TABLEs on purpose.
DO $$
DECLARE t record;
BEGIN
  FOR t IN
    SELECT c.relname AS tbl, tg.tgname AS trg
    FROM pg_trigger tg
    JOIN pg_class     c ON c.oid = tg.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_proc      p ON p.oid = tg.tgfoid
    WHERE NOT tg.tgisinternal
      AND n.nspname = 'public'
      AND c.relname NOT LIKE 'communit%'
      AND c.relname NOT IN ('message_reactions', 'channel_read_states')
      AND p.prosrc ILIKE '%communit%'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t.trg, t.tbl);
    RAISE NOTICE 'Dropped untracked community trigger: %.%', t.tbl, t.trg;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Tables (CASCADE clears FKs, policies, indexes and publication membership)
-- ---------------------------------------------------------------------------
DROP TABLE IF EXISTS public.community_poll_votes   CASCADE;
DROP TABLE IF EXISTS public.community_poll_options CASCADE;
DROP TABLE IF EXISTS public.community_polls        CASCADE;
DROP TABLE IF EXISTS public.channel_read_states    CASCADE;
DROP TABLE IF EXISTS public.message_reactions      CASCADE;
DROP TABLE IF EXISTS public.community_messages     CASCADE;
DROP TABLE IF EXISTS public.community_channels     CASCADE;
DROP TABLE IF EXISTS public.community_members      CASCADE;
DROP TABLE IF EXISTS public.communities            CASCADE;

-- NOTE: public.poll_votes is the FEED poll feature (migration 122), not
-- community_poll_votes. It is deliberately left untouched.

-- ---------------------------------------------------------------------------
-- 3. Functions that existed only to serve communities
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.handle_new_community()                CASCADE;
DROP FUNCTION IF EXISTS public.handle_club_community()               CASCADE;
DROP FUNCTION IF EXISTS public.handle_club_member_community()        CASCADE;
DROP FUNCTION IF EXISTS public.handle_event_community()              CASCADE;
DROP FUNCTION IF EXISTS public.handle_event_registration_community() CASCADE;

-- RLS helpers from 136/137. Verified used only by community policies, which
-- are already gone with their tables.
DROP FUNCTION IF EXISTS public.is_community_member(uuid, uuid)  CASCADE;
DROP FUNCTION IF EXISTS public.is_community_admin(uuid, uuid)   CASCADE;
DROP FUNCTION IF EXISTS public.is_channel_member(uuid, uuid)    CASCADE;
DROP FUNCTION IF EXISTS public.is_channel_moderator(uuid, uuid) CASCADE;

-- ---------------------------------------------------------------------------
-- 4. Verification — all four must report OK
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  leftover_tables   int;
  leftover_funcs    int;
  leftover_triggers int;
BEGIN
  SELECT count(*) INTO leftover_tables
  FROM pg_tables
  WHERE schemaname = 'public'
    AND (tablename LIKE 'communit%' OR tablename IN ('message_reactions', 'channel_read_states'));

  SELECT count(*) INTO leftover_funcs
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN ('handle_new_community', 'handle_club_community',
                      'handle_club_member_community', 'handle_event_community',
                      'handle_event_registration_community', 'is_community_member',
                      'is_community_admin', 'is_channel_member', 'is_channel_moderator');

  SELECT count(*) INTO leftover_triggers
  FROM pg_trigger tg
  JOIN pg_class c ON c.oid = tg.tgrelid
  JOIN pg_proc  p ON p.oid = tg.tgfoid
  WHERE NOT tg.tgisinternal AND p.prosrc ILIKE '%communit%';

  RAISE NOTICE 'communities tables remaining:   % (expect 0)', leftover_tables;
  RAISE NOTICE 'communities functions remaining: % (expect 0)', leftover_funcs;
  RAISE NOTICE 'triggers still referencing them: % (expect 0)', leftover_triggers;

  IF leftover_tables + leftover_funcs + leftover_triggers > 0 THEN
    RAISE EXCEPTION 'Communities removal incomplete — see notices above';
  END IF;

  -- Clubs and events must still be intact.
  IF to_regclass('public.clubs') IS NULL OR to_regclass('public.events') IS NULL THEN
    RAISE EXCEPTION 'Clubs/events tables missing — this migration must not have touched them';
  END IF;

  RAISE NOTICE 'OK: communities removed, clubs and events intact';
END $$;
