-- Give every Depof space a starter README without replacing user files.
create or replace function public.create_space_readme()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.files (space_id, path, is_folder, content, version_initialized)
  values (
    new.id,
    'README.md',
    false,
    E'# Guía rápida\n\nTrabaja aquí en tus webs: crea y edita archivos para construir tu proyecto.\n\n## Pasos básicos\n1. Crea o abre un archivo.\n2. Escribe tu HTML, CSS o JavaScript.\n3. Guarda los cambios y revisa la vista previa.\n\n## Ejemplos pequeños\n\nHTML:\n```html\n<h1>Mi web</h1>\n<p>Hola mundo</p>\n```\n\nCSS:\n```css\nbody { font-family: sans-serif; }\n```\n\nJavaScript:\n```js\nconsole.log("Hola mundo");\n```\n',
    true
  )
  on conflict (space_id, path) do nothing;

  return new;
end;
$$;

drop trigger if exists spaces_create_readme on public.spaces;
create trigger spaces_create_readme
after insert on public.spaces
for each row
execute function public.create_space_readme();

-- Also add the starter guide to spaces that already exist, but never overwrite one.
insert into public.files (space_id, path, is_folder, content, version_initialized)
select
  s.id,
  'README.md',
  false,
  E'# Guía rápida\n\nTrabaja aquí en tus webs: crea y edita archivos para construir tu proyecto.\n\n## Pasos básicos\n1. Crea o abre un archivo.\n2. Escribe tu HTML, CSS o JavaScript.\n3. Guarda los cambios y revisa la vista previa.\n\n## Ejemplos pequeños\n\nHTML:\n```html\n<h1>Mi web</h1>\n<p>Hola mundo</p>\n```\n\nCSS:\n```css\nbody { font-family: sans-serif; }\n```\n\nJavaScript:\n```js\nconsole.log("Hola mundo");\n```\n',
  true
from public.spaces s
on conflict (space_id, path) do nothing;
