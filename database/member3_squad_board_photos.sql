-- ============================================================================
-- CalorieSnap - Squad meal board: photos of shared meals + snacks (Member 3)
-- Run AFTER member5_squad.sql. Safe to run more than once.
--
-- Extends squad_board() from member5_squad.sql. Everything it returned before
-- is unchanged; five columns are added at the end:
--   breakfast_photo / lunch_photo / dinner_photo / snack_photo
--       Photo of today's meal in that slot, ONLY when its owner shared it to the
--       feed as 'public' or 'circle'. Private meals stay a plain check mark, so the
--       original rule still holds: members cannot see meals that were not shared.
--   snack_count
--       How many snacks were logged today (a number only, like the slot booleans).
--
-- The return type changes, so the old function has to be dropped first.
-- ============================================================================

drop function if exists public.squad_board(uuid);

create function public.squad_board(p_group_id uuid)
returns table (
  user_id         uuid,
  full_name       text,
  username        text,
  avatar_url      text,
  is_me           boolean,
  streak_days     integer,
  calories_today  integer,
  calorie_target  integer,
  has_breakfast   boolean,
  has_lunch       boolean,
  has_dinner      boolean,
  nudged_slots    text[],
  breakfast_photo text,
  lunch_photo     text,
  dinner_photo    text,
  snack_count     integer,
  snack_photo     text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if not public.is_squad_member(p_group_id) then
    raise exception 'You are not a member of this squad';
  end if;

  return query
  with today_meals as (
    select ml.id, ml.user_id, ml.category, ml.calories, ml.logged_at
    from public.meals ml
    join public.group_members gm on gm.user_id = ml.user_id and gm.group_id = p_group_id
    where (ml.logged_at at time zone 'Asia/Kuala_Lumpur')::date = v_today
  ),
  -- A meal's photo is only visible when it was posted to the feed for others to see.
  shared_photos as (
    select distinct on (t.id)
      t.id as meal_id, t.user_id, t.category, t.logged_at,
      coalesce(sp.image_url, ml.image_url) as photo
    from today_meals t
    join public.social_posts sp on sp.meal_id = t.id and sp.visibility in ('public', 'circle')
    join public.meals ml on ml.id = t.id
    where coalesce(sp.image_url, ml.image_url) is not null
    order by t.id, sp.created_at desc
  )
  select
    p.id,
    p.full_name,
    p.username,
    p.avatar_url,
    p.id = auth.uid(),
    public.meal_streak(p.id),
    coalesce((select sum(t.calories) from today_meals t where t.user_id = p.id), 0)::int,
    coalesce(p.daily_calorie_target, 1850),
    exists (select 1 from today_meals t where t.user_id = p.id and t.category = 'Breakfast'),
    exists (select 1 from today_meals t where t.user_id = p.id and t.category = 'Lunch'),
    exists (select 1 from today_meals t where t.user_id = p.id and t.category = 'Dinner'),
    coalesce(array(
      select distinct n.meal_slot
      from public.group_nudges n
      where n.group_id = p_group_id
        and n.sender_id = auth.uid()
        and n.target_user_id = p.id
        and (n.created_at at time zone 'Asia/Kuala_Lumpur')::date = v_today
    ), '{}'),
    (select s.photo from shared_photos s where s.user_id = p.id and s.category = 'Breakfast' order by s.logged_at desc limit 1),
    (select s.photo from shared_photos s where s.user_id = p.id and s.category = 'Lunch'     order by s.logged_at desc limit 1),
    (select s.photo from shared_photos s where s.user_id = p.id and s.category = 'Dinner'    order by s.logged_at desc limit 1),
    (select count(*) from today_meals t where t.user_id = p.id and t.category = 'Snacks')::int,
    (select s.photo from shared_photos s where s.user_id = p.id and s.category = 'Snacks'    order by s.logged_at desc limit 1)
  from public.group_members gm
  join public.profiles p on p.id = gm.user_id
  where gm.group_id = p_group_id
  order by 6 desc, p.full_name;
end;
$$;

revoke all on function public.squad_board(uuid) from public, anon;
grant execute on function public.squad_board(uuid) to authenticated;
