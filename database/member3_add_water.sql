-- ============================================================================
-- CalorieSnap - add_water(): add a drink in one statement (Member 3)
-- Safe to run more than once.
--
-- Before: the app worked out the new total itself and saved it. Two quick taps
-- (or two devices) could both read 500 ml and both save 750 ml, losing a drink.
-- Now the database adds the amount to whatever is stored and returns the total.
-- A negative amount is the undo. The total stays between 0 and 20,000 ml.
--
-- Runs as the caller (security invoker), so the existing daily_metrics RLS
-- still decides whose row can be touched.
-- ============================================================================

create or replace function public.add_water(p_ml integer, p_date date default null)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_date date := coalesce(p_date, (now() at time zone 'Asia/Kuala_Lumpur')::date);
  v_total integer;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;
  if p_ml is null or p_ml = 0 or abs(p_ml) > 5000 then
    raise exception 'Amount must be between -5000 and 5000 ml, and not 0';
  end if;

  insert into public.daily_metrics (user_id, metric_date, water_ml)
  values (v_uid, v_date, least(20000, greatest(0, p_ml)))
  on conflict (user_id, metric_date) do update
    set water_ml = least(20000, greatest(0, coalesce(public.daily_metrics.water_ml, 0) + p_ml))
  returning water_ml into v_total;

  return v_total;
end;
$$;

revoke all on function public.add_water(integer, date) from public, anon;
grant execute on function public.add_water(integer, date) to authenticated;
