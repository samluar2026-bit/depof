-- Versionado independiente por espacio. Cada cambio en los archivos de la web actualiza su versión.
-- Los archivos internos de Depof (.depof/, p. ej. el registro de actividad) no cuentan como cambio de la web.
alter table public.spaces
  add column if not exists web_version numeric(10,2) not null default 1.00,
  add column if not exists web_version_initialized boolean not null default false;

-- Los espacios existentes parten de la versión 1.00 y desde aquí registran cambios.
update public.spaces set web_version_initialized = true where web_version_initialized = false;

create or replace function public.bump_space_web_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    -- El primer lote de archivos de un espacio nuevo establece su versión base 1.00.
    update public.spaces as s
    set
      web_version_initialized = true,
      web_version = case when s.web_version_initialized then s.web_version + 1.00 else s.web_version end
    where s.id in (select distinct n.space_id from new_rows as n where not n.is_folder and n.path not like '.depof/%');
  elsif tg_op = 'DELETE' then
    update public.spaces as s
    set web_version = s.web_version + 1.00
    where s.id in (select distinct o.space_id from old_rows as o where not o.is_folder and o.path not like '.depof/%');
  elsif tg_op = 'UPDATE' then
    with changed_spaces as (
      select distinct n.space_id
      from new_rows as n
      join old_rows as o on o.id = n.id
      where (n.content is distinct from o.content
        or n.path is distinct from o.path
        or n.is_folder is distinct from o.is_folder
        or n.space_id is distinct from o.space_id)
        and (not n.is_folder or not o.is_folder)
        and not (n.path like '.depof/%' and o.path like '.depof/%')
      union
      select distinct o.space_id
      from old_rows as o
      join new_rows as n on n.id = o.id
      where (n.content is distinct from o.content
        or n.path is distinct from o.path
        or n.is_folder is distinct from o.is_folder
        or n.space_id is distinct from o.space_id)
        and (not n.is_folder or not o.is_folder)
        and not (n.path like '.depof/%' and o.path like '.depof/%')
    )
    update public.spaces as s
    set
      web_version_initialized = true,
      web_version = case when s.web_version_initialized then s.web_version + 1.00 else s.web_version end
    where s.id in (select space_id from changed_spaces);
  end if;
  return null;
end;
$$;

drop trigger if exists files_web_version_after_insert on public.files;
create trigger files_web_version_after_insert
after insert on public.files
referencing new table as new_rows
for each statement execute function public.bump_space_web_version();

drop trigger if exists files_web_version_after_update on public.files;
create trigger files_web_version_after_update
after update on public.files
referencing old table as old_rows new table as new_rows
for each statement execute function public.bump_space_web_version();

drop trigger if exists files_web_version_after_delete on public.files;
create trigger files_web_version_after_delete
after delete on public.files
referencing old table as old_rows
for each statement execute function public.bump_space_web_version();

revoke all on function public.bump_space_web_version() from public, anon, authenticated;
