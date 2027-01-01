-- Saved backend URLs and public keys must only be readable by space owners and approved collaborators.
drop policy if exists depof_saved_backends_select on public.depof_saved_backends;
create policy depof_saved_backends_select on public.depof_saved_backends
  for select to authenticated
  using (public.depof_can_edit_legacy_space(space_id));
