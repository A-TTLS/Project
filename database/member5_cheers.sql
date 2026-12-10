-- ============================================================================
-- CalorieSnap · Member 5 (Aloysius) · SCRUM-38: encouragement reactions
-- Run AFTER member5_squad.sql. Safe to run more than once.
--
-- A squadmate who has logged a meal can be cheered with a reaction
-- (👏 🔥 💪 🥗). Nudges remind people who have NOT logged yet; cheers celebrate
-- people who HAVE.
--
-- Rules (checked on the server):
--   * both people are in the same squad, and you cannot cheer yourself
--   * the meal slot must already be logged today (Malaysian date)
--   * one cheer per person per slot per day; sending again changes the emoji
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. Table
-- ----------------------------------------------------------------------------
create table if not exists public.squad_cheers (
  id             uuid primary key default gen_random_uuid(),
  group_id       uuid not null references public.group_circles(id) on delete cascade,
  sender_id      uuid not null references public.profiles(id) on delete cascade,
  target_user_id uuid not null references public.profiles(id) on delete cascade,
  meal_slot      text not null check (meal_slot in ('Breakfast', 'Lunch', 'Dinner')),
  emoji          text not null check (emoji in ('👏', '🔥', '💪', '🥗')),
  cheer_date     date not null default ((now() at time zone 'Asia/Kuala_Lumpur')::date),
  created_at     timestamptz not null default now(),
  check (sender_id <> target_user_id),
  unique (group_id, sender_id, target_user_id, meal_slot, cheer_date)
);

create index if not exists idx_squad_cheers_group_date
  on public.squad_cheers (group_id, cheer_date);

-- Squadmates may read the cheers in their squad; nobody writes directly.
alter table public.squad_cheers enable row level security;
drop policy if exists "Squadmates can see cheers" on public.squad_cheers;
create policy "Squadmates can see cheers"
  on public.squad_cheers for select
  to authenticated
  using (public.is_squad_member(group_id));


-- ----------------------------------------------------------------------------
-- 2. send_cheer(): cheer a squadmate's logged meal (or change the emoji)
-- ----------------------------------------------------------------------------
create or replace function public.send_cheer(
  p_group_id       uuid,
  p_target_user_id uuid,
  p_meal_slot      text,
  p_emoji          text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
begin
  if v_user is null then
    raise exception 'Not signed in';
  end if;
  if p_meal_slot not in ('Breakfast', 'Lunch', 'Dinner') then
    raise exception 'Unknown meal slot';
  end if;
  if p_emoji not in ('👏', '🔥', '💪', '🥗') then
    raise exception 'Unknown reaction';
  end if;
  if p_target_user_id = v_user then
    raise exception 'You cannot cheer yourself';
  end if;
  if not public.is_squad_member(p_group_id) then
    raise exception 'You are not a member of this squad';
  end if;
  if not exists (select 1 from public.group_members
                 where group_id = p_group_id and user_id = p_target_user_id) then
    raise exception 'That person is not in this squad';
  end if;
  if not exists (select 1 from public.meals
                 where user_id = p_target_user_id
                   and category = p_meal_slot
                   and (logged_at at time zone 'Asia/Kuala_Lumpur')::date = v_today) then
    raise exception 'They have not logged % yet', lower(p_meal_slot);
  end if;

  insert into public.squad_cheers (group_id, sender_id, target_user_id, meal_slot, emoji, cheer_date)
  values (p_group_id, v_user, p_target_user_id, p_meal_slot, p_emoji, v_today)
  on conflict (group_id, sender_id, target_user_id, meal_slot, cheer_date)
  do update set emoji = excluded.emoji, created_at = now();
end;
$$;


-- ----------------------------------------------------------------------------
-- 3. remove_cheer(): take back my cheer on a slot
-- ----------------------------------------------------------------------------
create or replace function public.remove_cheer(
  p_group_id       uuid,
  p_target_user_id uuid,
  p_meal_slot      text
)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.squad_cheers
  where group_id = p_group_id
    and sender_id = auth.uid()
    and target_user_id = p_target_user_id
    and meal_slot = p_meal_slot
    and cheer_date = (now() at time zone 'Asia/Kuala_Lumpur')::date;
$$;


-- ----------------------------------------------------------------------------
-- 4. squad_cheers_today(): reactions on today's board, grouped per slot
-- ----------------------------------------------------------------------------
create or replace function public.squad_cheers_today(p_group_id uuid)
returns table (
  target_user_id uuid,
  meal_slot      text,
  emoji          text,
  cheer_count    integer,
  mine           boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.target_user_id,
         c.meal_slot,
         c.emoji,
         count(*)::int,
         bool_or(c.sender_id = auth.uid())
  from public.squad_cheers c
  where c.group_id = p_group_id
    and c.cheer_date = (now() at time zone 'Asia/Kuala_Lumpur')::date
    and public.is_squad_member(p_group_id)
  group by c.target_user_id, c.meal_slot, c.emoji
  order by c.target_user_id, c.meal_slot, count(*) desc;
$$;


-- ----------------------------------------------------------------------------
-- 5. Who may call the functions
-- ----------------------------------------------------------------------------
revoke all on function public.send_cheer(uuid, uuid, text, text)  from public, anon;
revoke all on function public.remove_cheer(uuid, uuid, text)      from public, anon;
revoke all on function public.squad_cheers_today(uuid)            from public, anon;

grant execute on function public.send_cheer(uuid, uuid, text, text) to authenticated;
grant execute on function public.remove_cheer(uuid, uuid, text)     to authenticated;
grant execute on function public.squad_cheers_today(uuid)           to authenticated;
