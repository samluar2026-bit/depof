-- Cierra el descifrado público de archivos.
-- Antes: public.depof_decrypt_file_content y public.depof_decrypt_file_versions se podían llamar
-- por /rest/v1/rpc como anónimo, así que cualquiera podía descifrar el contenido guardado.
-- Ahora: el descifrado vive en el esquema depof_crypto, que la API (PostgREST) no publica.
-- La vista public.files lo sigue usando por dentro, así que la app funciona igual y
-- las reglas de seguridad (RLS) de depof_files_encrypted_store siguen decidiendo quién lee cada archivo.

create schema if not exists depof_crypto;
revoke all on schema depof_crypto from public;
-- La vista files es security_invoker: quien la lee necesita poder usar el esquema y las funciones,
-- pero no puede llamarlas por la API porque depof_crypto no es un esquema expuesto.
grant usage on schema depof_crypto to anon, authenticated, service_role;

create or replace function depof_crypto.decrypt_file_content(p_value text)
returns text language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if p_value is null then return null; end if;
  if left(p_value, 12) <> 'depofenc:v1:' then return p_value; end if;
  return extensions.pgp_sym_decrypt(decode(substr(p_value, 13), 'base64'), public.depof_secret_key());
end
$$;

create or replace function depof_crypto.decrypt_file_versions(p_versions jsonb)
returns jsonb language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
declare item jsonb; result jsonb := '[]'::jsonb;
begin
  if p_versions is null then return null; end if;
  if jsonb_typeof(p_versions) <> 'array' then return p_versions; end if;
  for item in select value from jsonb_array_elements(p_versions) loop
    if jsonb_typeof(item) = 'object' and jsonb_typeof(item->'content') = 'string' then
      item := jsonb_set(item, '{content}', to_jsonb(depof_crypto.decrypt_file_content(item->>'content')), true);
    end if;
    result := result || jsonb_build_array(item);
  end loop;
  return result;
end
$$;

revoke all on function depof_crypto.decrypt_file_content(text) from public;
revoke all on function depof_crypto.decrypt_file_versions(jsonb) from public;
grant execute on function depof_crypto.decrypt_file_content(text) to anon, authenticated, service_role;
grant execute on function depof_crypto.decrypt_file_versions(jsonb) to anon, authenticated, service_role;

-- Misma vista, mismas columnas; ahora descifra con las funciones ocultas.
create or replace view public.files with (security_invoker = true) as
select id, space_id, path,
       depof_crypto.decrypt_file_content(content) as content,
       is_folder,
       depof_crypto.decrypt_file_versions(versions) as versions,
       version_initialized, updated_at, created_at
from public.depof_files_encrypted_store;
grant select, insert, update, delete on public.files to anon, authenticated, service_role;

-- Fuera de la API: ni anónimos ni usuarios pueden descifrar llamando a /rest/v1/rpc.
-- (Se dejan para el servidor por si alguna función interna las usa.)
revoke all on function public.depof_decrypt_file_content(text) from public, anon, authenticated;
revoke all on function public.depof_decrypt_file_versions(jsonb) from public, anon, authenticated;
grant execute on function public.depof_decrypt_file_content(text) to service_role;
grant execute on function public.depof_decrypt_file_versions(jsonb) to service_role;

-- Función de trigger: no debe llamarse por la API (los triggers siguen funcionando).
revoke execute on function public.depof_encrypt_secret_column() from public, anon, authenticated;

notify pgrst, 'reload schema';
