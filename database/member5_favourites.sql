-- ============================================================================
-- Member 5 · SCRUM-16 Re-log from recent foods and favourites
-- Run after schema.sql and rls.sql. Safe to run more than once.
-- "Recent" needs no table: it is read from public.meals.
-- ============================================================================

create table if not exists public.favourite_foods (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  name        text not null check (length(trim(name)) > 0),
  category    text not null check (category in ('Breakfast', 'Lunch', 'Dinner', 'Snacks')),
  calories    int  not null check (calories >= 0),
  protein_g   numeric(6, 2) not null default 0,
  carbs_g     numeric(6, 2) not null default 0,
  fat_g       numeric(6, 2) not null default 0,
  created_at  timestamptz not null default now()
);

-- One favourite per food name per user (case-insensitive).
create unique index if not exists favourite_foods_user_name_key
  on public.favourite_foods (user_id, lower(name));

alter table public.favourite_foods enable row level security;

drop policy if exists "Users can read own favourites" on public.favourite_foods;
create policy "Users can read own favourites"
  on public.favourite_foods for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can add own favourites" on public.favourite_foods;
create policy "Users can add own favourites"
  on public.favourite_foods for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can remove own favourites" on public.favourite_foods;
create policy "Users can remove own favourites"
  on public.favourite_foods for delete
  to authenticated
  using (auth.uid() = user_id);

notify pgrst, 'reload schema';
