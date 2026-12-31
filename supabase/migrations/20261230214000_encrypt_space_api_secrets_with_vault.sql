-- Guarda los secretos de API cifrados con una clave administrada por Supabase Vault.
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'depof_space_secrets_key') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'depof_space_secrets_key',
      'Clave de cifrado de secretos de API de Depof',
      null
    );
  end if;
end
$$;

create or replace function public.depof_encrypt_secret_value(p_value text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_key text;
begin
  select decrypted_secret into v_key from vault.decrypted_secrets
  where name = 'depof_space_secrets_key' limit 1;
  if v_key is null then raise exception 'No está disponible la clave de cifrado de Depof.'; end if;
  return 'v1:' || encode(extensions.pgp_sym_encrypt(p_value, v_key, 'cipher-algo=aes256, compress-algo=0'), 'base64');
end
$$;

create or replace function public.depof_decrypt_secret_by_token(p_token_hash text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_key text; v_cipher text;
begin
  select value into v_cipher from public.space_secrets where token = p_token_hash limit 1;
  if v_cipher is null or left(v_cipher, 3) <> 'v1:' then return null; end if;
  select decrypted_secret into v_key from vault.decrypted_secrets
  where name = 'depof_space_secrets_key' limit 1;
  if v_key is null then raise exception 'No está disponible la clave de cifrado de Depof.'; end if;
  return extensions.pgp_sym_decrypt(decode(substr(v_cipher, 4), 'base64'), v_key);
end
$$;

revoke all on function public.depof_encrypt_secret_value(text) from public, anon, authenticated;
revoke all on function public.depof_decrypt_secret_by_token(text) from public, anon, authenticated;
grant execute on function public.depof_encrypt_secret_value(text) to service_role;
grant execute on function public.depof_decrypt_secret_by_token(text) to service_role;
