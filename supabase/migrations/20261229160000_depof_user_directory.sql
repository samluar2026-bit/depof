create table if not exists public.depof_user_profiles (
  user_key text primary key check (char_length(user_key) between 1 and 80),
  user_name text not null check (char_length(btrim(user_name)) between 1 and 40),
  icon text not null default 'none',
  updated_at timestamptz not null default now()
);
create index if not exists depof_user_profiles_name_idx on public.depof_user_profiles (lower(user_name));

create table if not exists public.depof_user_likes (
  id uuid primary key default gen_random_uuid(),
  liker_key text not null check (char_length(liker_key) between 1 and 80),
  liker_name text not null check (char_length(btrim(liker_name)) between 1 and 40),
  target_key text not null check (char_length(target_key) between 1 and 80),
  target_name text not null check (char_length(btrim(target_name)) between 1 and 40),
  created_at timestamptz not null default now(),
  constraint depof_user_likes_unique unique (liker_key, target_key),
  constraint depof_user_likes_not_self check (liker_key <> target_key)
);
create index if not exists depof_user_likes_target_idx on public.depof_user_likes (target_key);

alter table public.depof_user_profiles enable row level security;
alter table public.depof_user_likes enable row level security;
drop policy if exists depof_user_profiles_public_read on public.depof_user_profiles;
create policy depof_user_profiles_public_read on public.depof_user_profiles for select to anon, authenticated using (true);
drop policy if exists depof_user_profiles_public_write on public.depof_user_profiles;
create policy depof_user_profiles_public_write on public.depof_user_profiles for insert to anon, authenticated with check (true);
drop policy if exists depof_user_profiles_public_update on public.depof_user_profiles;
create policy depof_user_profiles_public_update on public.depof_user_profiles for update to anon, authenticated using (true) with check (true);
drop policy if exists depof_user_likes_public_read on public.depof_user_likes;
create policy depof_user_likes_public_read on public.depof_user_likes for select to anon, authenticated using (true);
drop policy if exists depof_user_likes_public_write on public.depof_user_likes;
create policy depof_user_likes_public_write on public.depof_user_likes for insert to anon, authenticated with check (true);
drop policy if exists depof_user_likes_public_delete on public.depof_user_likes;
create policy depof_user_likes_public_delete on public.depof_user_likes for delete to anon, authenticated using (true);
grant select, insert, update on public.depof_user_profiles to anon, authenticated;
grant select, insert, delete on public.depof_user_likes to anon, authenticated;
notify pgrst, 'reload schema';