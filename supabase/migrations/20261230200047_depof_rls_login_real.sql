-- Login real: leer espacios es público; solo el dueño (y sus colaboradores aprobados) pueden editarlos.
create or replace function public.depof_name_key(p text) returns text language sql immutable set search_path = '' as $$
  select lower(regexp_replace(btrim(normalize(coalesce(p, ''), NFC)), '\s+', ' ', 'g'))
$$;
create or replace function public.depof_my_name_key() returns text language sql stable security definer set search_path = '' as $$
  select i.name_key from public.depof_identities i where i.user_id = (select auth.uid())
$$;
create or replace function public.depof_owns_space(p_space_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.spaces s where s.id = p_space_id and public.depof_name_key(s.owner_name) = public.depof_my_name_key())
$$;
create or replace function public.depof_edits_space(p_space_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.depof_owns_space(p_space_id) or exists (
    select 1 from public.members m where m.space_id = p_space_id and m.status = 'approved'
      and public.depof_name_key(m.user_name) = public.depof_my_name_key())
$$;
revoke execute on function public.depof_my_name_key() from public, anon;
grant execute on function public.depof_my_name_key(), public.depof_owns_space(uuid), public.depof_edits_space(uuid), public.depof_name_key(text) to authenticated;
grant execute on function public.depof_owns_space(uuid), public.depof_edits_space(uuid), public.depof_name_key(text) to anon;

drop policy if exists spaces_public_access on public.spaces;
drop policy if exists files_public_access on public.files;
drop policy if exists members_public_access on public.members;

create policy spaces_read on public.spaces for select to anon, authenticated using (true);
create policy spaces_create_own on public.spaces for insert to authenticated with check (public.depof_name_key(owner_name) = public.depof_my_name_key());
create policy spaces_update_owner on public.spaces for update to authenticated using (public.depof_owns_space(id)) with check (public.depof_name_key(owner_name) = public.depof_my_name_key());
create policy spaces_delete_owner on public.spaces for delete to authenticated using (public.depof_owns_space(id));

create policy files_read on public.files for select to anon, authenticated using (true);
create policy files_insert_editors on public.files for insert to authenticated with check (public.depof_edits_space(space_id));
create policy files_update_editors on public.files for update to authenticated using (public.depof_edits_space(space_id)) with check (public.depof_edits_space(space_id));
create policy files_delete_editors on public.files for delete to authenticated using (public.depof_edits_space(space_id));

create policy members_read on public.members for select to anon, authenticated using (true);
create policy members_request_or_invite on public.members for insert to authenticated with check (
  (public.depof_name_key(user_name) = public.depof_my_name_key() and status = 'pending') or public.depof_owns_space(space_id));
create policy members_update_owner on public.members for update to authenticated using (public.depof_owns_space(space_id)) with check (public.depof_owns_space(space_id));
create policy members_delete_owner_or_self on public.members for delete to authenticated using (
  public.depof_owns_space(space_id) or public.depof_name_key(user_name) = public.depof_my_name_key());
