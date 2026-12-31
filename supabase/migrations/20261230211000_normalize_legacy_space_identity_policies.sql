-- Normaliza espacios en blanco al comparar nombres de identidad con los nombres heredados.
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

drop policy if exists spaces_create_identity_owner on public.spaces;
create policy spaces_create_identity_owner on public.spaces
for insert to authenticated
with check (lower(regexp_replace(btrim(owner_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key());
drop policy if exists spaces_update_identity_owner on public.spaces;
create policy spaces_update_identity_owner on public.spaces
for update to authenticated using (public.depof_owns_legacy_space(id))
with check (lower(regexp_replace(btrim(owner_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key());
drop policy if exists members_request_self_or_owner on public.members;
create policy members_request_self_or_owner on public.members
for insert to authenticated
with check (
  (lower(regexp_replace(btrim(user_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key() and status = 'pending')
  or public.depof_owns_legacy_space(space_id)
);
drop policy if exists members_delete_owner_or_self on public.members;
create policy members_delete_owner_or_self on public.members
for delete to authenticated using (
  public.depof_owns_legacy_space(space_id)
  or lower(regexp_replace(btrim(user_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
);
notify pgrst, 'reload schema';
