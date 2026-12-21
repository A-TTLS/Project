-- ============================================================================
-- CalorieSnap · Member 3 (Hui Zhen) · SCRUM-82: "Followers" post visibility
-- Run AFTER member5_social.sql. Safe to run more than once.
--
-- The app now offers three choices when you post, the same everywhere:
--   Everyone  (public)  → every signed-in user: Discover + Following
--   Followers (circle)  → people who follow you, and your squadmates
--   Only me   (private) → you only
--
-- Before this file, "circle" reached squadmates only, but there is no
-- squad feed to see them in, so the label was confusing. Squadmates still see
-- these posts; followers now do too. The stored value stays 'circle', so
-- existing posts need no change.
-- ============================================================================


-- Does the signed-in user follow this person?
create or replace function public.follows_user(p_other_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.follows f
    where f.follower_id = auth.uid()
      and f.following_id = p_other_user_id
  );
$$;

revoke all on function public.follows_user(uuid) from public, anon;
grant execute on function public.follows_user(uuid) to authenticated;


-- Who can see which post.
drop policy if exists "Posts follow their visibility" on public.social_posts;
create policy "Posts follow their visibility"
  on public.social_posts for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or visibility = 'public'
    or (visibility = 'circle'
        and (public.follows_user(user_id) or public.shares_squad(user_id)))
  );


-- Protein behind a post: same rule as the post itself.
create or replace function public.post_protein(p_post_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select m.protein_g
  from public.social_posts p
  join public.meals m on m.id = p.meal_id
  where p.id = p_post_id
    and (
      p.user_id = auth.uid()
      or p.visibility = 'public'
      or (p.visibility = 'circle'
          and (public.follows_user(p.user_id) or public.shares_squad(p.user_id)))
    );
$$;
