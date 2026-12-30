-- La política también evalúa la identidad de una sesión anónima (que devuelve NULL).
grant execute on function public.depof_current_identity_name_key() to anon, authenticated;

drop policy if exists members_read_public_or_related on public.members;
create policy members_read_public_or_related on public.members
for select to anon, authenticated
using (
  exists (
    select 1 from public.spaces s
    where s.id = members.space_id and not coalesce(s.is_private, false)
  )
  or public.depof_can_edit_legacy_space(space_id)
  or lower(regexp_replace(btrim(user_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
);
notify pgrst, 'reload schema';