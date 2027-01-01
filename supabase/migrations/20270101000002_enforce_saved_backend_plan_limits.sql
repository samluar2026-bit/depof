-- Enforce saved backend limits atomically. Only the server's service-role client may call the RPC.
create or replace function public.depof_save_backend_limited(
  p_id uuid, p_space_id uuid, p_name text, p_url text, p_host text,
  p_anon_key text, p_created_by uuid, p_limit integer
) returns public.depof_saved_backends
language plpgsql security definer set search_path = public, pg_temp
as $$
declare saved public.depof_saved_backends;
begin
  if p_limit not in (10, 20) then raise exception 'Invalid backend limit'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_space_id::text, 0));
  if (select count(*) from public.depof_saved_backends where space_id = p_space_id) >= p_limit then
    raise exception 'BACKEND_LIMIT';
  end if;
  insert into public.depof_saved_backends (id, space_id, name, url, host, anon_key, created_by)
  values (p_id, p_space_id, p_name, p_url, p_host, p_anon_key, p_created_by)
  returning * into saved;
  return saved;
end;
$$;
revoke all on function public.depof_save_backend_limited(uuid, uuid, text, text, text, text, uuid, integer) from public, anon, authenticated;
grant execute on function public.depof_save_backend_limited(uuid, uuid, text, text, text, text, uuid, integer) to service_role;
drop policy if exists depof_saved_backends_insert on public.depof_saved_backends;
