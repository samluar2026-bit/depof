create or replace function public.depof_seo_update(
  p_id uuid,
  p_space_id uuid,
  p_title text,
  p_description text,
  p_images jsonb
)
returns public.depof_space_seo
language plpgsql
security definer
set search_path = public
as $function$
declare
  r public.depof_space_seo;
  img jsonb;
begin
  if coalesce(trim(p_title), '') = '' or length(trim(p_title)) > 70 then
    raise exception 'El nombre debe tener entre 1 y 70 caracteres';
  end if;
  if length(coalesce(trim(p_description), '')) > 300 then
    raise exception 'La descripción no puede superar 300 caracteres';
  end if;
  if p_images is null or jsonb_typeof(p_images) <> 'array' then
    p_images := '[]'::jsonb;
  end if;
  if jsonb_array_length(p_images) > 4 then
    raise exception 'Puedes usar hasta 4 imágenes';
  end if;
  for img in select * from jsonb_array_elements(p_images) loop
    if jsonb_typeof(img) <> 'string' or not (img #>> '{}' like 'data:image/%' or img #>> '{}' like 'https://%') then
      raise exception 'Imagen no válida';
    end if;
  end loop;
  update public.depof_space_seo
  set title = trim(p_title),
      description = coalesce(trim(p_description), ''),
      images = p_images
  where id = p_id and space_id = p_space_id
  returning * into r;
  if not found then
    raise exception 'No se encontró el SEO de este espacio';
  end if;
  return r;
end
$function$;

grant execute on function public.depof_seo_update(uuid, uuid, text, text, jsonb) to anon, authenticated;
