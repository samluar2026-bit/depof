-- Multiple saved Supabase backends per Depof space.
-- The active connection remains in depof_space_backends; selecting a saved
-- backend copies it into that active row, preserving existing runtime behavior.

create table if not exists public.depof_saved_backends (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  url text not null check (char_length(url) <= 200 and url ~ '^https://[a-z0-9.-]+$'),
  host text not null check (char_length(host) <= 200),
  anon_key text check (public.depof_is_public_supabase_key(anon_key)),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (space_id, name)
);

create index if not exists depof_saved_backends_space_created_idx
  on public.depof_saved_backends (space_id, created_at desc);

alter table public.depof_saved_backends enable row level security;

drop policy if exists depof_saved_backends_select on public.depof_saved_backends;
create policy depof_saved_backends_select on public.depof_saved_backends
  for select to anon, authenticated using (true);

drop policy if exists depof_saved_backends_insert on public.depof_saved_backends;
create policy depof_saved_backends_insert on public.depof_saved_backends
  for insert to authenticated
  with check (public.depof_can_edit_legacy_space(space_id) and created_by = auth.uid());

drop policy if exists depof_saved_backends_update on public.depof_saved_backends;
create policy depof_saved_backends_update on public.depof_saved_backends
  for update to authenticated
  using (public.depof_can_edit_legacy_space(space_id))
  with check (public.depof_can_edit_legacy_space(space_id) and created_by = auth.uid());

drop policy if exists depof_saved_backends_delete on public.depof_saved_backends;
create policy depof_saved_backends_delete on public.depof_saved_backends
  for delete to authenticated using (public.depof_can_edit_legacy_space(space_id));

grant select on public.depof_saved_backends to anon, authenticated;
grant insert, update, delete on public.depof_saved_backends to authenticated;
