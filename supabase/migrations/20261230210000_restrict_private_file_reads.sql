-- Private-space files are readable only by the owner or an approved collaborator.
-- Public spaces remain readable to anon and authenticated users.
drop policy if exists files_read on public.files;
drop policy if exists files_public_access on public.files;
drop policy if exists files_read_public_or_editor on public.files;

create policy files_read_public_or_editor on public.files
for select to anon, authenticated
using (
  exists (
    select 1
    from public.spaces s
    where s.id = files.space_id
      and coalesce(s.is_private, false) = false
  )
  or (
    (select auth.uid()) is not null
    and public.depof_can_edit_legacy_space(files.space_id)
  )
);
