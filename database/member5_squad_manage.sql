-- ============================================================================
-- CalorieSnap · Member 5 (Aloysius) · SCRUM-39: leave a squad or remove a member
-- Run AFTER member5_squad.sql. Safe to run more than once.
--
--   leave_squad()          leave; the squad always keeps an admin, and an
--                          empty squad is deleted
--   remove_squad_member()  an admin removes someone from the squad
-- ============================================================================


-- Leaving now goes through leave_squad(), so the direct delete is closed.
drop policy if exists "Users can leave a squad" on public.group_members;


-- ----------------------------------------------------------------------------
-- 1. leave_squad()
-- ----------------------------------------------------------------------------
-- If the last admin leaves, the member who joined earliest becomes admin.
-- If nobody is left, the squad (and its nudges and cheers) is deleted.
create or replace function public.leave_squad(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Not signed in';
  end if;

  -- Lock the squad so two people leaving at once cannot both skip the admin hand-over.
  perform 1 from public.group_circles where id = p_group_id for update;

  delete from public.group_members
  where group_id = p_group_id and user_id = v_user;

  if not found then
    raise exception 'You are not a member of this squad';
  end if;

  if not exists (select 1 from public.group_members where group_id = p_group_id) then
    delete from public.group_circles where id = p_group_id;
    return;
  end if;

  if not exists (select 1 from public.group_members
                 where group_id = p_group_id and role = 'admin') then
    update public.group_members
    set role = 'admin'
    where id = (
      select id from public.group_members
      where group_id = p_group_id
      order by joined_at
      limit 1
    );
  end if;
end;
$$;


-- ----------------------------------------------------------------------------
-- 2. remove_squad_member()
-- ----------------------------------------------------------------------------
create or replace function public.remove_squad_member(p_group_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Not signed in';
  end if;
  if p_user_id = v_user then
    raise exception 'Use Leave to remove yourself';
  end if;
  if not exists (select 1 from public.group_members
                 where group_id = p_group_id and user_id = v_user and role = 'admin') then
    raise exception 'Only a squad admin can remove members';
  end if;

  delete from public.group_members
  where group_id = p_group_id and user_id = p_user_id;

  if not found then
    raise exception 'That person is not in this squad';
  end if;
end;
$$;


-- ----------------------------------------------------------------------------
-- 3. Who may call the functions
-- ----------------------------------------------------------------------------
revoke all on function public.leave_squad(uuid)               from public, anon;
revoke all on function public.remove_squad_member(uuid, uuid) from public, anon;

grant execute on function public.leave_squad(uuid)               to authenticated;
grant execute on function public.remove_squad_member(uuid, uuid) to authenticated;
