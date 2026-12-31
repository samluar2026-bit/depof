-- Registra qué membresías creó o elevó cada autorización para revocar solo lo concedido por ella.
create table if not exists public.depof_account_access_member_grants (
  request_id uuid not null references public.depof_account_access_requests(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  previous_status text,
  primary key (request_id, member_id)
);
alter table public.depof_account_access_member_grants enable row level security;
revoke all on public.depof_account_access_member_grants from public, anon, authenticated;

create or replace function public.depof_decide_account_access(
  p_request_id uuid, p_accept boolean, p_space_ids uuid[] default '{}'
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_request public.depof_account_access_requests%rowtype;
  v_owner_name text;
  v_requester_name text;
  v_member_id uuid;
  v_previous_status text;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
  select * into v_request from public.depof_account_access_requests
    where id = p_request_id and owner_user_id = auth.uid() and status = 'pending' for update;
  if not found then raise exception 'La solicitud ya no está pendiente.'; end if;
  select depof_name into v_owner_name from public.depof_identities where user_id = auth.uid();
  if not p_accept then
    update public.depof_account_access_requests set status='rejected', decided_at=now() where id=p_request_id;
    return;
  end if;
  if coalesce(array_length(p_space_ids, 1), 0) = 0 then raise exception 'Selecciona al menos un espacio.'; end if;
  if exists (
    select 1 from unnest(p_space_ids) as selected(id)
    where not exists (select 1 from public.spaces s
      where s.id=selected.id and public.depof_name_key(s.owner_name)=public.depof_name_key(v_owner_name))
  ) then raise exception 'La selección contiene un espacio que no te pertenece.'; end if;
  if exists (
    select 1 from public.depof_account_access_requests r
    where r.owner_user_id=auth.uid() and r.requester_user_id=v_request.requester_user_id
      and r.status='accepted' and r.id<>p_request_id
  ) then raise exception 'Esta persona ya tiene una autorización activa tuya.'; end if;
  select depof_name into v_requester_name from public.depof_identities where user_id=v_request.requester_user_id;
  if v_requester_name is null then raise exception 'La cuenta solicitante ya no existe.'; end if;

  for v_member_id, v_previous_status in
    select m.id, m.status from public.members m
    where m.space_id=any(p_space_ids)
      and public.depof_name_key(m.user_name)=public.depof_name_key(v_requester_name)
  loop
    if v_previous_status <> 'approved' then
      insert into public.depof_account_access_member_grants(request_id, member_id, previous_status)
        values (p_request_id, v_member_id, v_previous_status);
      update public.members set status='approved' where id=v_member_id;
    end if;
  end loop;

  for v_member_id in
    select selected.id
    from (select distinct unnest(p_space_ids) as id) selected
    where not exists (
      select 1 from public.members m where m.space_id=selected.id
        and public.depof_name_key(m.user_name)=public.depof_name_key(v_requester_name)
    )
  loop
    insert into public.members(space_id, user_name, status)
      values (v_member_id, v_requester_name, 'approved')
      returning id into v_member_id;
    insert into public.depof_account_access_member_grants(request_id, member_id, previous_status)
      values (p_request_id, v_member_id, null);
  end loop;

  update public.depof_account_access_requests
    set status='accepted', space_ids=(select array_agg(distinct x) from unnest(p_space_ids) x), decided_at=now()
    where id=p_request_id;
end $$;

create or replace function public.depof_revoke_account_access(p_request_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_grant record;
begin
  perform 1 from public.depof_account_access_requests
    where id=p_request_id and owner_user_id=auth.uid() and status='accepted' for update;
  if not found then raise exception 'No se encontró el acceso aceptado.'; end if;
  for v_grant in
    select member_id, previous_status from public.depof_account_access_member_grants where request_id=p_request_id
  loop
    if v_grant.previous_status is null then
      delete from public.members where id=v_grant.member_id;
    else
      update public.members set status=v_grant.previous_status where id=v_grant.member_id;
    end if;
  end loop;
  delete from public.depof_account_access_member_grants where request_id=p_request_id;
  update public.depof_account_access_requests set status='revoked', decided_at=now() where id=p_request_id;
end $$;

revoke all on function public.depof_decide_account_access(uuid,boolean,uuid[]) from public, anon;
revoke all on function public.depof_revoke_account_access(uuid) from public, anon;
grant execute on function public.depof_decide_account_access(uuid,boolean,uuid[]) to authenticated;
grant execute on function public.depof_revoke_account_access(uuid) to authenticated;
notify pgrst, 'reload schema';
