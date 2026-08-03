-- Migration 152: Fix Security Definer Views (Supabase Security Advisor Fix)
-- Configures security_invoker = true so views enforce the querying user's RLS policies
-- instead of running as security definer.

ALTER VIEW public.leaderboard_department SET (security_invoker = true);
ALTER VIEW public.leaderboard_volunteers SET (security_invoker = true);
