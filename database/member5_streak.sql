-- ============================================================================
-- CalorieSnap · Member 5 (Aloysius) · SCRUM-40: see my logging streak
-- Run AFTER member5_squad.sql. Safe to run more than once.
--
-- A logged day = a Malaysian calendar day with at least one meal.
-- The current streak stays alive until a whole day passes with no meal
-- (same rule as meal_streak() in member5_squad.sql).
-- ============================================================================

create or replace function public.my_streak_summary()
returns table (
  current_streak integer,
  longest_streak integer,
  total_days     integer,
  logged_today   boolean,
  recent_days    date[]      -- logged days in the last 35 days, for the calendar
)
language sql
stable
set search_path = ''
as $$
  with today as (
    select (now() at time zone 'Asia/Kuala_Lumpur')::date as d
  ),
  days as (
    select distinct (m.logged_at at time zone 'Asia/Kuala_Lumpur')::date as d
    from public.meals m
    where m.user_id = auth.uid()
  ),
  -- Consecutive days share the same "run" value (date minus its position).
  islands as (
    select d, d - (row_number() over (order by d))::int as run from days
  ),
  runs as (
    select run, count(*)::int as length, max(d) as last_day from islands group by run
  )
  select
    coalesce((select r.length from runs r, today t
              where r.last_day >= t.d - 1
              order by r.last_day desc limit 1), 0),
    coalesce((select max(length) from runs), 0),
    (select count(*)::int from days),
    exists (select 1 from days, today where days.d = today.d),
    coalesce((select array_agg(days.d order by days.d) from days, today
              where days.d > today.d - 35), '{}')
  where auth.uid() is not null;
$$;

revoke all on function public.my_streak_summary() from public, anon;
grant execute on function public.my_streak_summary() to authenticated;
