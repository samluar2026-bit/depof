-- Archivos y carpetas privados dentro de espacios públicos.
-- Solo el propietario (login real) puede marcarlos o quitarlos, y solo él puede leerlos o cambiarlos.
-- Colaboradores y visitantes ven que existen (nombre + candado) pero la base de datos no les entrega su contenido.
create table if not exists public.file_privacy (
  space_id uuid not null references public.spaces(id) on delete cascade,
  path text not null check (length(btrim(path)) > 0 and length(path) <= 1024),
  is_folder boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (space_id, path)
);
alter table public.file_privacy enable row level security;

drop policy if exists file_privacy_read on public.file_privacy;
drop policy if exists file_privacy_owner_insert on public.file_privacy;
drop policy if exists file_privacy_owner_delete on public.file_privacy;
create policy file_privacy_read on public.file_privacy for select to anon, authenticated using (true);
create policy file_privacy_owner_insert on public.file_privacy for insert to authenticated with check (public.depof_owns_legacy_space(space_id));
create policy file_privacy_owner_delete on public.file_privacy for delete to authenticated using (public.depof_owns_legacy_space(space_id));
grant select on public.file_privacy to anon, authenticated;
grant insert, delete on public.file_privacy to authenticated;

-- ¿Esta ruta (o una carpeta que la contiene) es privada? Las copias de «Publicaciones anteriores»
-- también cuentan como privadas si el espacio tiene archivos privados (llevan su contenido dentro).
create or replace function public.depof_file_is_private(p_space_id uuid, p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.file_privacy fp
    where fp.space_id = p_space_id
      and (p_path = fp.path or starts_with(p_path, fp.path || '/')
           -- las copias de publicaciones anteriores llevan el contenido de todo, también lo privado
           or starts_with(p_path, '.depof/publicaciones/'))
  )
$$;
grant execute on function public.depof_file_is_private(uuid, text) to anon, authenticated;

-- Se puede ver o cambiar el archivo si no es privado, o si eres el propietario.
create or replace function public.depof_file_allowed(p_space_id uuid, p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not public.depof_file_is_private(p_space_id, p_path) or public.depof_owns_legacy_space(p_space_id)
$$;
grant execute on function public.depof_file_allowed(uuid, text) to anon, authenticated;

drop policy if exists files_read_public_or_editor on public.files;
create policy files_read_public_or_editor on public.files
for select to anon, authenticated
using (
  (
    exists (select 1 from public.spaces s where s.id = files.space_id and coalesce(s.is_private, false) = false)
    or ((select auth.uid()) is not null and public.depof_can_edit_legacy_space(files.space_id))
  )
  and public.depof_file_allowed(files.space_id, files.path)
);

drop policy if exists files_insert_editors on public.files;
create policy files_insert_editors on public.files for insert to authenticated
with check (public.depof_can_edit_legacy_space(space_id) and public.depof_file_allowed(space_id, path));

drop policy if exists files_update_editors on public.files;
create policy files_update_editors on public.files for update to authenticated
using (public.depof_can_edit_legacy_space(space_id) and public.depof_file_allowed(space_id, path))
with check (public.depof_can_edit_legacy_space(space_id) and public.depof_file_allowed(space_id, path));

drop policy if exists files_delete_editors on public.files;
create policy files_delete_editors on public.files for delete to authenticated
using (public.depof_can_edit_legacy_space(space_id) and public.depof_file_allowed(space_id, path));

-- Si el propietario renombra o borra un archivo privado, su candado se mueve o se borra con él.
create or replace function public.depof_file_privacy_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.file_privacy where space_id = old.space_id and path = old.path;
    return old;
  end if;
  if new.path is distinct from old.path then
    update public.file_privacy set path = new.path where space_id = old.space_id and path = old.path;
  end if;
  return new;
end $$;
revoke execute on function public.depof_file_privacy_follow() from public, anon, authenticated;
drop trigger if exists files_privacy_follow on public.files;
create trigger files_privacy_follow after update of path or delete on public.files
for each row execute function public.depof_file_privacy_follow();
