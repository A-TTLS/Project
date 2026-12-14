-- ============================================================================
-- CalorieSnap - SCRUM-73 Modify user target (Member 3)
-- SCRUM-28: custom targets must be within safe bounds
-- SCRUM-29: mark a target as custom so profile changes do not overwrite it
-- Safe to run more than once.
-- ============================================================================

-- SCRUM-29: true when the user set their own daily target
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_custom_target BOOLEAN NOT NULL DEFAULT false;

-- SCRUM-28: database-side safety net. The app applies stricter limits per sex
-- (see Frontend/src/services/targetService.ts). NOT VALID skips checking old rows.
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_daily_calorie_target_safe;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_daily_calorie_target_safe
  CHECK (daily_calorie_target BETWEEN 1000 AND 10000) NOT VALID;
