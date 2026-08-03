-- 010_gamification_levels.sql

-- Calculate level from XP with 50 levels (rescaled 0..24,700 XP)
CREATE OR REPLACE FUNCTION public.calculate_level(xp integer)
RETURNS integer AS $$
DECLARE
  thresholds integer[] := ARRAY[0, 40, 90, 160, 250, 340, 450, 580, 730, 900, 1080, 1280, 1500, 1740, 2000, 2260, 2560, 2880, 3220, 3600, 3950, 4340, 4760, 5210, 5700, 6140, 6620, 7140, 7700, 8300, 8860, 9460, 10090, 10760, 11500, 12180, 12900, 13660, 14460, 15300, 16080, 16910, 17790, 18720, 19700, 20600, 21550, 22550, 23600, 24700];
  i integer;
BEGIN
  FOR i IN REVERSE array_length(thresholds, 1)..1 LOOP
    IF xp >= thresholds[i] THEN
      RETURN i;
    END IF;
  END LOOP;
  RETURN 1;
END;
$$ LANGUAGE plpgsql IMMUTABLE;
