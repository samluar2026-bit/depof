-- Private-space files must not be readable through the public/anon API.
-- Public spaces remain readable; private files require the authenticated owner
-- or an approved collaborator via the existing identity helpers.
drop policy if exists files_read on public.files;
drop policy if exists files_public_access on public.files;

create policy files_read on public.files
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
    and public.depof_edits_space(files.space_id)
  )
);
