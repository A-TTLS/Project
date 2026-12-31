-- Member 3 · Keep profiles.streak_days from going stale.
--
-- profiles.streak_days is recalculated only when a meal is added or removed
-- (trigger in member5_squad.sql). If someone stops logging, nothing runs, so
-- the old number stays: Home and Profile kept saying "1-day streak" while the
-- Logging streak card (my_streak_summary) and the squad board said 0.
--
-- refresh_streaks() recalculates the streaks that are out of date. A streak
-- can only break, never grow, without a new meal, so only profiles with a
-- streak above 0 are checked. The app calls it once when it loads, before it
-- reads the profile, so Home, Profile, Rewards, the feed and other people's
-- profiles all show the real number.
--
-- Safe to run more than once.

create or replace function public.refresh_streaks()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changed integer;
begin
  if auth.uid() is null then
    return 0;
  end if;

  update public.profiles p
  set streak_days = public.meal_streak(p.id)
  where p.streak_days > 0
    and p.streak_days <> public.meal_streak(p.id);

  get diagnostics v_changed = row_count;
  return v_changed;
end;
$$;

revoke all on function public.refresh_streaks() from public, anon;
grant execute on function public.refresh_streaks() to authenticated;

-- One-off: fix everyone's streak now.
update public.profiles p
set streak_days = public.meal_streak(p.id)
where p.streak_days <> public.meal_streak(p.id);
