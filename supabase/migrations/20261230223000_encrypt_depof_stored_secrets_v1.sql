do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'depof_data_encryption_key_v1') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'depof_data_encryption_key_v1', 'Depof encryption key for stored API and Edge secrets');
  end if;
end $$;

create or replace function public.depof_secret_key()
returns text language sql security definer
set search_path = vault, pg_temp
as $$ select decrypted_secret from vault.decrypted_secrets where name = 'depof_data_encryption_key_v1' limit 1 $$;

create or replace function public.depof_encrypt_secret(p_value text)
returns text language sql security definer
set search_path = public, extensions, pg_temp
as $$
  select case when p_value is null then null
    when left(p_value, 9) = 'depofenc:' then p_value
    else 'depofenc:v1:' || encode(extensions.pgp_sym_encrypt(p_value, public.depof_secret_key(), 'cipher-algo=aes256'), 'base64')
  end
$$;

create or replace function public.depof_decrypt_secret(p_value text)
returns text language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if p_value is null then return null; end if;
  if left(p_value, 12) <> 'depofenc:v1:' then raise exception 'Secret value is not encrypted with the current Depof format'; end if;
  return extensions.pgp_sym_decrypt(decode(substr(p_value, 13), 'base64'), public.depof_secret_key());
end
$$;

create or replace function public.depof_encrypt_secret_column()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$ begin new.value := public.depof_encrypt_secret(new.value); return new; end $$;

drop trigger if exists depof_encrypt_space_secret on public.space_secrets;
create trigger depof_encrypt_space_secret before insert or update of value on public.space_secrets for each row execute function public.depof_encrypt_secret_column();
drop trigger if exists depof_encrypt_edge_secret on public.depof_edge_secrets;
create trigger depof_encrypt_edge_secret before insert or update of value on public.depof_edge_secrets for each row execute function public.depof_encrypt_secret_column();
drop trigger if exists depof_encrypt_api_key on public.depof_api_keys;
create trigger depof_encrypt_api_key before insert or update of value on public.depof_api_keys for each row execute function public.depof_encrypt_secret_column();

update public.space_secrets set value = public.depof_encrypt_secret(value) where value is not null and left(value, 9) <> 'depofenc:';
update public.depof_edge_secrets set value = public.depof_encrypt_secret(value) where value is not null and left(value, 9) <> 'depofenc:';
update public.depof_api_keys set value = public.depof_encrypt_secret(value) where value is not null and left(value, 9) <> 'depofenc:';

revoke all on function public.depof_secret_key() from public, anon, authenticated;
revoke all on function public.depof_encrypt_secret(text) from public, anon, authenticated;
revoke all on function public.depof_decrypt_secret(text) from public, anon, authenticated;
grant execute on function public.depof_secret_key() to service_role;
grant execute on function public.depof_encrypt_secret(text) to service_role;
grant execute on function public.depof_decrypt_secret(text) to service_role;
