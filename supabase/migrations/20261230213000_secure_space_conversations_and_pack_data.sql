-- Protege historiales, copias y conversaciones ligados a un espacio.
create or replace function public.depof_can_edit_legacy_space(p_space_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.spaces s
    where s.id::text = p_space_id
      and (
        public.depof_owns_legacy_space(s.id)
        or public.depof_is_legacy_member(s.id, array['approved']::text[])
      )
  )
$$;

create or replace function public.depof_is_legacy_participant(p_space_id text, p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.spaces s
    where s.id::text = p_space_id
      and lower(regexp_replace(btrim(s.owner_name), '[[:space:]]+', ' ', 'g')) =
          lower(regexp_replace(btrim(p_name), '[[:space:]]+', ' ', 'g'))
  )
  or exists (
    select 1 from public.members m
    where m.space_id::text = p_space_id and m.status = 'approved'
      and lower(regexp_replace(btrim(m.user_name), '[[:space:]]+', ' ', 'g')) =
          lower(regexp_replace(btrim(p_name), '[[:space:]]+', ' ', 'g'))
  )
$$;

revoke all on function public.depof_can_edit_legacy_space(text) from public;
revoke all on function public.depof_is_legacy_participant(text,text) from public;
grant execute on function public.depof_can_edit_legacy_space(text) to authenticated;
grant execute on function public.depof_is_legacy_participant(text,text) to authenticated;

-- Chat de colaboradores: solo participantes autenticados leen sus propios mensajes.
drop policy if exists collab_messages_open on public.collab_messages;
create policy collab_messages_read_participant on public.collab_messages
for select to authenticated
using (
  public.depof_can_edit_legacy_space(space_id)
  and (
    lower(regexp_replace(btrim(sender_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
    or lower(regexp_replace(btrim(recipient_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
  )
);
create policy collab_messages_send_as_identity on public.collab_messages
for insert to authenticated
with check (
  public.depof_can_edit_legacy_space(space_id)
  and lower(regexp_replace(btrim(sender_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
  and public.depof_is_legacy_participant(space_id, recipient_name)
);

drop policy if exists collab_calls_open on public.collab_calls;
create policy collab_calls_read_participant on public.collab_calls
for select to authenticated
using (
  public.depof_can_edit_legacy_space(space_id)
  and (
    lower(regexp_replace(btrim(caller_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
    or lower(regexp_replace(btrim(callee_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
  )
);
create policy collab_calls_create_as_identity on public.collab_calls
for insert to authenticated
with check (
  public.depof_can_edit_legacy_space(space_id)
  and lower(regexp_replace(btrim(caller_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
  and public.depof_is_legacy_participant(space_id, callee_name)
);
create policy collab_calls_update_participant on public.collab_calls
for update to authenticated
using (
  public.depof_can_edit_legacy_space(space_id)
  and (
    lower(regexp_replace(btrim(caller_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
    or lower(regexp_replace(btrim(callee_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
  )
)
with check (
  public.depof_can_edit_legacy_space(space_id)
  and public.depof_is_legacy_participant(space_id, caller_name)
  and public.depof_is_legacy_participant(space_id, callee_name)
  and (
    lower(regexp_replace(btrim(caller_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
    or lower(regexp_replace(btrim(callee_name), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
  )
);

-- Historial TinyFish: contenido visible solo a quienes pueden editar el espacio.
drop policy if exists tinyfish_conversations_open on public.tinyfish_conversations;
create policy tinyfish_conversations_space_read on public.tinyfish_conversations
for select to authenticated using (public.depof_can_edit_legacy_space(space_id));
create policy tinyfish_conversations_space_insert on public.tinyfish_conversations
for insert to authenticated with check (public.depof_can_edit_legacy_space(space_id));
create policy tinyfish_conversations_space_update on public.tinyfish_conversations
for update to authenticated using (public.depof_can_edit_legacy_space(space_id))
with check (public.depof_can_edit_legacy_space(space_id));
create policy tinyfish_conversations_space_delete on public.tinyfish_conversations
for delete to authenticated using (public.depof_can_edit_legacy_space(space_id));

-- Copias, informes y metadatos de formularios contienen información interna del proyecto.
drop policy if exists "depof_pack_backups abierto" on public.depof_pack_backups;
create policy depof_pack_backups_read_space on public.depof_pack_backups
for select to authenticated using (public.depof_can_edit_legacy_space(space_id));
create policy depof_pack_backups_insert_space on public.depof_pack_backups
for insert to authenticated with check (
  public.depof_can_edit_legacy_space(space_id)
  and lower(regexp_replace(btrim(created_by), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
);
create policy depof_pack_backups_delete_space on public.depof_pack_backups
for delete to authenticated using (public.depof_can_edit_legacy_space(space_id));

drop policy if exists "depof_pack_quality abierto" on public.depof_pack_quality;
create policy depof_pack_quality_read_space on public.depof_pack_quality
for select to authenticated using (public.depof_can_edit_legacy_space(space_id));
create policy depof_pack_quality_insert_space on public.depof_pack_quality
for insert to authenticated with check (
  public.depof_can_edit_legacy_space(space_id)
  and lower(regexp_replace(btrim(created_by), '[[:space:]]+', ' ', 'g')) = public.depof_current_identity_name_key()
);

drop policy if exists "depof_pack_form_fields abierto" on public.depof_pack_form_fields;
create policy depof_pack_form_fields_read_space on public.depof_pack_form_fields
for select to authenticated using (public.depof_can_edit_legacy_space(space_id));
create policy depof_pack_form_fields_insert_space on public.depof_pack_form_fields
for insert to authenticated with check (public.depof_can_edit_legacy_space(space_id));
create policy depof_pack_form_fields_update_space on public.depof_pack_form_fields
for update to authenticated using (public.depof_can_edit_legacy_space(space_id))
with check (public.depof_can_edit_legacy_space(space_id));
create policy depof_pack_form_fields_delete_space on public.depof_pack_form_fields
for delete to authenticated using (public.depof_can_edit_legacy_space(space_id));

-- Las solicitudes de cambios contienen operaciones y potencialmente fragmentos de código.
drop policy if exists space_change_requests_read_public on public.space_change_requests;
create policy space_change_requests_read_editors on public.space_change_requests
for select to authenticated using (public.depof_can_edit_legacy_space(space_id));

notify pgrst, 'reload schema';