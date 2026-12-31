-- Encrypt Depof file bodies and version history transparently while preserving the existing files API.
create or replace function public.depof_encrypt_file_content(p_value text)
returns text language sql security definer
set search_path = public, extensions, pg_temp
as $$
  select case when p_value is null then null
    when left(p_value, 9) = 'depofenc:' then p_value
    else 'depofenc:v1:' || encode(extensions.pgp_sym_encrypt(p_value, public.depof_secret_key(), 'cipher-algo=aes256'), 'base64')
  end
$$;

create or replace function public.depof_decrypt_file_content(p_value text)
returns text language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if p_value is null then return null; end if;
  if left(p_value, 12) <> 'depofenc:v1:' then return p_value; end if;
  return extensions.pgp_sym_decrypt(decode(substr(p_value, 13), 'base64'), public.depof_secret_key());
end
$$;

create or replace function public.depof_encrypt_file_versions(p_versions jsonb)
returns jsonb language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
declare item jsonb; result jsonb := '[]'::jsonb;
begin
  if p_versions is null then return null; end if;
  if jsonb_typeof(p_versions) <> 'array' then return p_versions; end if;
  for item in select value from jsonb_array_elements(p_versions) loop
    if jsonb_typeof(item) = 'object' and jsonb_typeof(item->'content') = 'string' then
      item := jsonb_set(item, '{content}', to_jsonb(public.depof_encrypt_file_content(item->>'content')), true);
    end if;
    result := result || jsonb_build_array(item);
  end loop;
  return result;
end
$$;

create or replace function public.depof_decrypt_file_versions(p_versions jsonb)
returns jsonb language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
declare item jsonb; result jsonb := '[]'::jsonb;
begin
  if p_versions is null then return null; end if;
  if jsonb_typeof(p_versions) <> 'array' then return p_versions; end if;
  for item in select value from jsonb_array_elements(p_versions) loop
    if jsonb_typeof(item) = 'object' and jsonb_typeof(item->'content') = 'string' then
      item := jsonb_set(item, '{content}', to_jsonb(public.depof_decrypt_file_content(item->>'content')), true);
    end if;
    result := result || jsonb_build_array(item);
  end loop;
  return result;
end
$$;

revoke all on function public.depof_encrypt_file_content(text) from public;
revoke all on function public.depof_decrypt_file_content(text) from public;
revoke all on function public.depof_encrypt_file_versions(jsonb) from public;
revoke all on function public.depof_decrypt_file_versions(jsonb) from public;
grant execute on function public.depof_encrypt_file_content(text) to anon, authenticated, service_role;
grant execute on function public.depof_decrypt_file_content(text) to anon, authenticated, service_role;
grant execute on function public.depof_encrypt_file_versions(jsonb) to anon, authenticated, service_role;
grant execute on function public.depof_decrypt_file_versions(jsonb) to anon, authenticated, service_role;

do $$
begin
  if to_regclass('public.depof_files_encrypted_store') is null then
    alter table public.files rename to depof_files_encrypted_store;
  end if;
end $$;

create or replace view public.files with (security_invoker = true) as
select id, space_id, path,
       public.depof_decrypt_file_content(content) as content,
       is_folder,
       public.depof_decrypt_file_versions(versions) as versions,
       version_initialized, updated_at, created_at
from public.depof_files_encrypted_store;

create or replace function public.depof_files_view_write()
returns trigger language plpgsql security invoker
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.depof_files_encrypted_store
      (id, space_id, path, content, is_folder, versions, version_initialized, updated_at, created_at)
    values
      (coalesce(new.id, gen_random_uuid()), new.space_id, new.path,
       public.depof_encrypt_file_content(new.content), coalesce(new.is_folder, false),
       coalesce(public.depof_encrypt_file_versions(new.versions), '[]'::jsonb),
       coalesce(new.version_initialized, false), coalesce(new.updated_at, now()), coalesce(new.created_at, now()));
    return new;
  elsif tg_op = 'UPDATE' then
    update public.depof_files_encrypted_store
    set space_id = new.space_id, path = new.path,
        content = public.depof_encrypt_file_content(new.content),
        is_folder = new.is_folder,
        versions = coalesce(public.depof_encrypt_file_versions(new.versions), '[]'::jsonb),
        version_initialized = new.version_initialized,
        updated_at = new.updated_at, created_at = new.created_at
    where id = old.id;
    return new;
  elsif tg_op = 'DELETE' then
    delete from public.depof_files_encrypted_store where id = old.id;
    return old;
  end if;
  return null;
end
$$;

create trigger depof_files_view_insert instead of insert on public.files
for each row execute function public.depof_files_view_write();
create trigger depof_files_view_update instead of update on public.files
for each row execute function public.depof_files_view_write();
create trigger depof_files_view_delete instead of delete on public.files
for each row execute function public.depof_files_view_write();

grant select, insert, update, delete on public.files to anon, authenticated, service_role;

update public.depof_files_encrypted_store
set content = public.depof_encrypt_file_content(content),
    versions = coalesce(public.depof_encrypt_file_versions(versions), '[]'::jsonb)
where (content is not null and left(content, 9) <> 'depofenc:')
   or (versions is not null and jsonb_typeof(versions) = 'array'
       and exists (select 1 from jsonb_array_elements(versions) v
                   where jsonb_typeof(v->'content') = 'string' and left(v->>'content', 9) <> 'depofenc:'));

notify pgrst, 'reload schema';