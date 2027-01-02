-- El historial de TinyFish solo es accesible para el dueño y colaboradores aprobados del espacio.
-- La tabla antes permitía operaciones anon con USING/WITH CHECK (true), ignorando la identidad de Depof.
alter table public.tinyfish_conversations enable row level security;

drop policy if exists "tinyfish_conversations_open" on public.tinyfish_conversations;
drop policy if exists tinyfish_conversations_space_read on public.tinyfish_conversations;
drop policy if exists tinyfish_conversations_space_insert on public.tinyfish_conversations;
drop policy if exists tinyfish_conversations_space_update on public.tinyfish_conversations;
drop policy if exists tinyfish_conversations_space_delete on public.tinyfish_conversations;

revoke all on public.tinyfish_conversations from anon;
revoke all on public.tinyfish_conversations from authenticated;
grant select, insert, update, delete on public.tinyfish_conversations to authenticated;

create policy tinyfish_conversations_space_read
on public.tinyfish_conversations
for select to authenticated
using (
  space_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and public.depof_edits_space(space_id::uuid)
);

create policy tinyfish_conversations_space_insert
on public.tinyfish_conversations
for insert to authenticated
with check (
  space_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and public.depof_edits_space(space_id::uuid)
);

create policy tinyfish_conversations_space_update
on public.tinyfish_conversations
for update to authenticated
using (
  space_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and public.depof_edits_space(space_id::uuid)
)
with check (
  space_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and public.depof_edits_space(space_id::uuid)
);

create policy tinyfish_conversations_space_delete
on public.tinyfish_conversations
for delete to authenticated
using (
  space_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and public.depof_edits_space(space_id::uuid)
);

notify pgrst, 'reload schema';
