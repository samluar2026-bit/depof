create table if not exists public.depof_user_profiles (
  user_key text primary key check (char_length(user_key) between 1 and 80),
  user_name text not null check (char_length(btrim(user_name)) between 1 and 40),
  icon text not null default 'none',
  updated_at timestamptz not null default now()
);
create index if not exists depof_user_profiles_name_idx on public.depof_user_profiles (lower(user_name));

alter table public.depof_user_profiles enable row level security;
drop policy if exists depof_user_profiles_public_read on public.depof_user_profiles;
create policy depof_user_profiles_public_read on public.depof_user_profiles
  for select to anon, authenticated using (true);
drop policy if exists depof_user_profiles_public_insert on public.depof_user_profiles;
create policy depof_user_profiles_public_insert on public.depof_user_profiles
  for insert to anon, authenticated with check (true);
drop policy if exists depof_user_profiles_public_update on public.depof_user_profiles;
create policy depof_user_profiles_public_update on public.depof_user_profiles
  for update to anon, authenticated using (true) with check (true);
grant select, insert, update on public.depof_user_profiles to anon, authenticated;
