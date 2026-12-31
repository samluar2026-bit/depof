-- Cierra el acceso heredado a espacios, archivos y miembros.
-- Mantiene lectura pública de espacios públicos y edición solo para dueño/colaboradores aprobados.

create or replace function public.depof_current_identity_name_key()
returns text language sql stable security definer set search_path = '' as $$
  select i.name_key from public.depof_identities i
  where i.user_id = (select auth.uid()) limit 1
$$;

create or replace function public.depof_owns_legacy_space(p_space_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.spaces s
    join public.depof_identities i
      on lower(regexp_replace(btrim(s.owner_name), '[[:space:]]+', ' ', 'g')) = i.name_key
    where s.id = p_space_id and i.user_id = (select auth.uid())
  )
$$;

create or replace function public.depof_is_legacy_member(p_space_id uuid, p_statuses text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    join public.depof_identities i
      on lower(regexp_replace(btrim(m.user_name), '[[:space:]]+', ' ', 'g')) = i.name_key
    where m.space_id = p_space_id and m.status = any(p_statuses)
      and i.user_id = (select auth.uid())
  )
$$;

create or replace function public.depof_can_view_legacy_space(p_space_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.spaces s
    where s.id = p_space_id and (
      not coalesce(s.is_private, false)
      or public.depof_owns_legacy_space(s.id)
      or public.depof_is_legacy_member(s.id, array['pending','approved']::text[])
    )
  )
$$;

create or replace function public.depof_can_edit_legacy_space(p_space_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.depof_owns_legacy_space(p_space_id)
      or public.depof_is_legacy_member(p_space_id, array['approved']::text[])
$$;

revoke all on function public.depof_current_identity_name_key() from public, anon;
revoke all on function public.depof_owns_legacy_space(uuid) from public;
revoke all on function public.depof_is_legacy_member(uuid,text[]) from public;
revoke all on function public.depof_can_view_legacy_space(uuid) from public;
revoke all on function public.depof_can_edit_legacy_space(uuid) from public;
grant execute on function public.depof_owns_legacy_space(uuid) to anon, authenticated;
grant execute on function public.depof_is_legacy_member(uuid,text[]) to anon, authenticated;
grant execute on function public.depof_can_view_legacy_space(uuid) to anon, authenticated;
grant execute on function public.depof_can_edit_legacy_space(uuid) to anon, authenticated;

alter table public.spaces enable row level security;
alter table public.files enable row level security;
alter table public.members enable row level security;

drop policy if exists spaces_public_access on public.spaces;
drop policy if exists spaces_read on public.spaces;
drop policy if exists spaces_create_own on public.spaces;
drop policy if exists spaces_update_owner on public.spaces;
drop policy if exists spaces_delete_owner on public.spaces;

create policy spaces_read_public_or_member on public.spaces
for select to anon, authenticated using (public.depof_can_view_legacy_space(id));
create policy spaces_create_identity_owner on public.spaces
for insert to authenticated
with check (lower(regexp_replace(btrim(owner_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key());
create policy spaces_update_identity_owner on public.spaces
for update to authenticated
using (public.depof_owns_legacy_space(id))
with check (lower(regexp_replace(btrim(owner_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key());
create policy spaces_delete_identity_owner on public.spaces
for delete to authenticated using (public.depof_owns_legacy_space(id));

drop policy if exists files_public_access on public.files;
drop policy if exists files_read on public.files;
drop policy if exists files_insert_editors on public.files;
drop policy if exists files_update_editors on public.files;
drop policy if exists files_delete_editors on public.files;

create policy files_read_public_or_editor on public.files
for select to anon, authenticated
using (
  exists (select 1 from public.spaces s where s.id = files.space_id and not coalesce(s.is_private, false))
  or public.depof_can_edit_legacy_space(space_id)
);
create policy files_insert_editors on public.files
for insert to authenticated with check (public.depof_can_edit_legacy_space(space_id));
create policy files_update_editors on public.files
for update to authenticated using (public.depof_can_edit_legacy_space(space_id))
with check (public.depof_can_edit_legacy_space(space_id));
create policy files_delete_editors on public.files
for delete to authenticated using (public.depof_can_edit_legacy_space(space_id));

drop policy if exists members_public_access on public.members;
drop policy if exists members_read on public.members;
drop policy if exists members_request_or_invite on public.members;
drop policy if exists members_update_owner on public.members;
drop policy if exists members_delete_owner_or_self on public.members;

create policy members_read_public_or_related on public.members
for select to anon, authenticated
using (
  exists (select 1 from public.spaces s where s.id = members.space_id and not coalesce(s.is_private, false))
  or public.depof_can_edit_legacy_space(space_id)
  or lower(regexp_replace(btrim(user_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
);
create policy members_request_self_or_owner on public.members
for insert to authenticated
with check (
  (lower(regexp_replace(btrim(user_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key() and status = 'pending')
  or public.depof_owns_legacy_space(space_id)
);
create policy members_update_identity_owner on public.members
for update to authenticated
using (public.depof_owns_legacy_space(space_id)) with check (public.depof_owns_legacy_space(space_id));
create policy members_delete_owner_or_self on public.members
for delete to authenticated
using (
  public.depof_owns_legacy_space(space_id)
  or lower(regexp_replace(btrim(user_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
);

notify pgrst, 'reload schema';
