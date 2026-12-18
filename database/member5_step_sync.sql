-- ============================================================================
-- Member 5 · iPhone step sync (Apple Shortcuts → Supabase)
-- Run after schema.sql and rls.sql. Safe to run more than once.
--
-- Each user gets a private random sync code. An Apple Shortcut on the iPhone
-- reads today's steps from Apple Health and calls sync_steps(code, steps).
-- The code can ONLY raise today's steps for its owner; it cannot read or change
-- anything else, and the user can reset it from Profile at any time.
-- ============================================================================

create table if not exists public.step_sync_codes (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  code        text not null unique,
  created_at  timestamptz not null default now(),
  last_synced_at timestamptz,
  last_steps  int
);

alter table public.step_sync_codes enable row level security;
revoke all on public.step_sync_codes from anon;
grant select on public.step_sync_codes to authenticated;

-- Users may see their own row (code + last sync). Writes only via the functions below.
drop policy if exists "Users can read own step sync code" on public.step_sync_codes;
create policy "Users can read own step sync code"
  on public.step_sync_codes for select
  to authenticated
  using (auth.uid() = user_id);

-- 32 hex characters from a random UUID (no extension needed).
create or replace function public.new_step_sync_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select replace(gen_random_uuid()::text, '-', '');
$$;

-- Returns the signed-in user's code, creating it on first use.
create or replace function public.get_step_sync_code()
returns table (code text, last_synced_at timestamptz, last_steps int)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  insert into public.step_sync_codes (user_id, code)
  values (v_uid, public.new_step_sync_code())
  on conflict (user_id) do nothing;

  return query
    select s.code, s.last_synced_at, s.last_steps
    from public.step_sync_codes s
    where s.user_id = v_uid;
end;
$$;

-- Replaces the signed-in user's code (the old one stops working immediately).
create or replace function public.reset_step_sync_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := public.new_step_sync_code();
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  insert into public.step_sync_codes (user_id, code)
  values (v_uid, v_code)
  on conflict (user_id) do update
    set code = excluded.code, created_at = now(), last_synced_at = null, last_steps = null;

  return v_code;
end;
$$;

-- Called by the Apple Shortcut (no login, only the code).
-- Raises today's (Malaysia date) steps to p_steps; never lowers them.
-- p_steps is numeric because Shortcuts may send 5432.0; it is rounded below.
drop function if exists public.sync_steps(text, int);
create or replace function public.sync_steps(p_code text, p_steps numeric)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  v_total int;
  v_steps int;
begin
  if p_code is null or length(trim(p_code)) <> 32 then
    raise exception 'Invalid sync code';
  end if;
  if p_steps is null or p_steps < 0 or p_steps > 100000 then
    raise exception 'Steps must be between 0 and 100000';
  end if;
  v_steps := round(p_steps)::int;

  select user_id into v_uid
  from public.step_sync_codes
  where code = lower(trim(p_code));

  if v_uid is null then
    raise exception 'Invalid sync code';
  end if;

  insert into public.daily_metrics (user_id, metric_date, steps_count)
  values (v_uid, v_today, v_steps)
  on conflict (user_id, metric_date) do update
    set steps_count = greatest(coalesce(public.daily_metrics.steps_count, 0), excluded.steps_count)
  returning steps_count into v_total;

  update public.step_sync_codes
  set last_synced_at = now(), last_steps = v_steps
  where user_id = v_uid;

  return json_build_object('ok', true, 'date', v_today, 'steps', v_total);
end;
$$;

-- Permissions: only these entry points are callable.
revoke all on function public.new_step_sync_code() from public, anon, authenticated;
revoke all on function public.get_step_sync_code() from public, anon;
revoke all on function public.reset_step_sync_code() from public, anon;
revoke all on function public.sync_steps(text, numeric) from public;
grant execute on function public.get_step_sync_code() to authenticated;
grant execute on function public.reset_step_sync_code() to authenticated;
grant execute on function public.sync_steps(text, numeric) to anon, authenticated;

notify pgrst, 'reload schema';
