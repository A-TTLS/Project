-- ============================================================================
-- CalorieSnap - workout_sessions: one row per logged workout (Member 3, SCRUM-76)
-- Safe to run more than once.
--
-- daily_metrics keeps one workout row per day (total minutes, total kcal and
-- only the LAST name), so logging Zumba then Hiking showed only "Hiking".
-- This table keeps every session on its own. daily_metrics stays as it is for
-- the Home tile and Trends totals; the app writes to both.
-- ============================================================================

create table if not exists public.workout_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  logged_at    timestamptz not null default now(),
  -- The user's local day, so a late-night session stays on the right date
  session_date date not null default ((now() at time zone 'Asia/Kuala_Lumpur')::date),
  label        text not null check (char_length(label) between 1 and 60),
  minutes      integer not null check (minutes between 0 and 600),
  kcal         integer not null check (kcal between 0 and 5000),
  intensity    text check (intensity in ('Light', 'Moderate', 'Hard'))
);

create index if not exists workout_sessions_user_date_idx
  on public.workout_sessions (user_id, session_date desc, logged_at desc);

alter table public.workout_sessions enable row level security;

-- Each user reads, adds and removes only their own sessions.
drop policy if exists "workout_sessions_select_own" on public.workout_sessions;
create policy "workout_sessions_select_own" on public.workout_sessions
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "workout_sessions_insert_own" on public.workout_sessions;
create policy "workout_sessions_insert_own" on public.workout_sessions
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "workout_sessions_delete_own" on public.workout_sessions;
create policy "workout_sessions_delete_own" on public.workout_sessions
  for delete to authenticated using (user_id = auth.uid());

revoke all on public.workout_sessions from anon;
grant select, insert, delete on public.workout_sessions to authenticated;
