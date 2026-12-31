-- Acceso delegado y revocable a espacios concretos. Nunca comparte credenciales ni sesiones.
create table if not exists public.depof_account_access_requests (
  id uuid primary key default gen_random_uuid(),
  requester_user_id uuid not null references auth.users(id) on delete cascade,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  requester_name text not null,
  owner_name text not null,
  status text not null default 'pending' check (status in ('pending','accepted','rejected','revoked')),
  space_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (requester_user_id <> owner_user_id)
);
create index if not exists depof_access_owner_pending_idx
  on public.depof_account_access_requests(owner_user_id, created_at desc) where status = 'pending';
alter table public.depof_account_access_requests enable row level security;
revoke all on public.depof_account_access_requests from anon, authenticated;

create or replace function public.depof_request_account_access(p_owner_name text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_requester uuid := auth.uid(); v_requester_name text; v_owner uuid; v_owner_name text; v_id uuid;
begin
  if v_requester is null then raise exception 'Inicia sesión para solicitar acceso.'; end if;
  select depof_name into v_requester_name from public.depof_identities where user_id = v_requester;
  if v_requester_name is null then raise exception 'No se encontró tu cuenta de Depof.'; end if;
  select user_id, depof_name into v_owner, v_owner_name from public.depof_identities
    where name_key = public.depof_name_key(p_owner_name) limit 1;
  if v_owner is null then raise exception 'No encontramos esa cuenta de Depof.'; end if;
  if v_owner = v_requester then raise exception 'No puedes solicitar acceso a tu propia cuenta.'; end if;
  select id into v_id from public.depof_account_access_requests
    where requester_user_id = v_requester and owner_user_id = v_owner and status = 'pending'
    order by created_at desc limit 1;
  if v_id is not null then return v_id; end if;
  insert into public.depof_account_access_requests(requester_user_id, owner_user_id, requester_name, owner_name)
    values (v_requester, v_owner, v_requester_name, v_owner_name) returning id into v_id;
  return v_id;
end $$;

create or replace function public.depof_list_account_access_requests()
returns table(request_id uuid, requester_name text, created_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select r.id, r.requester_name, r.created_at
  from public.depof_account_access_requests r
  where r.owner_user_id = (select auth.uid()) and r.status = 'pending'
  order by r.created_at desc
$$;

create or replace function public.depof_decide_account_access(
  p_request_id uuid, p_accept boolean, p_space_ids uuid[] default '{}'
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_request public.depof_account_access_requests%rowtype; v_owner_name text; v_requester_name text;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
  select * into v_request from public.depof_account_access_requests
    where id = p_request_id and owner_user_id = auth.uid() and status = 'pending' for update;
  if not found then raise exception 'La solicitud ya no está pendiente.'; end if;
  select depof_name into v_owner_name from public.depof_identities where user_id = auth.uid();
  if not p_accept then
    update public.depof_account_access_requests set status='rejected', decided_at=now()
      where id=p_request_id;
    return;
  end if;
  if coalesce(array_length(p_space_ids, 1), 0) = 0 then raise exception 'Selecciona al menos un espacio.'; end if;
  if exists (
    select 1 from unnest(p_space_ids) as selected(id)
    where not exists (select 1 from public.spaces s
      where s.id=selected.id and public.depof_name_key(s.owner_name)=public.depof_name_key(v_owner_name))
  ) then raise exception 'La selección contiene un espacio que no te pertenece.'; end if;
  select depof_name into v_requester_name from public.depof_identities where user_id=v_request.requester_user_id;
  if v_requester_name is null then raise exception 'La cuenta solicitante ya no existe.'; end if;
  insert into public.members(space_id, user_name, status)
    select selected.id, v_requester_name, 'approved'
    from (select distinct unnest(p_space_ids) as id) selected
    where not exists (
      select 1 from public.members m where m.space_id=selected.id
        and public.depof_name_key(m.user_name)=public.depof_name_key(v_requester_name)
    );
  update public.depof_account_access_requests
    set status='accepted', space_ids=(select array_agg(distinct x) from unnest(p_space_ids) x), decided_at=now()
    where id=p_request_id;
end $$;

-- El propietario puede revocar una solicitud aceptada y sus membresías desde la misma función.
create or replace function public.depof_revoke_account_access(p_request_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_request public.depof_account_access_requests%rowtype; v_requester_name text;
begin
  select * into v_request from public.depof_account_access_requests
    where id=p_request_id and owner_user_id=auth.uid() and status='accepted' for update;
  if not found then raise exception 'No se encontró el acceso aceptado.'; end if;
  select depof_name into v_requester_name from public.depof_identities where user_id=v_request.requester_user_id;
  delete from public.members m where m.space_id=any(v_request.space_ids)
    and public.depof_name_key(m.user_name)=public.depof_name_key(v_requester_name);
  update public.depof_account_access_requests set status='revoked', decided_at=now() where id=p_request_id;
end $$;

revoke all on function public.depof_request_account_access(text) from public, anon;
revoke all on function public.depof_list_account_access_requests() from public, anon;
revoke all on function public.depof_decide_account_access(uuid,boolean,uuid[]) from public, anon;
revoke all on function public.depof_revoke_account_access(uuid) from public, anon;
grant execute on function public.depof_request_account_access(text) to authenticated;
grant execute on function public.depof_list_account_access_requests() to authenticated;
grant execute on function public.depof_decide_account_access(uuid,boolean,uuid[]) to authenticated;
grant execute on function public.depof_revoke_account_access(uuid) to authenticated;
notify pgrst, 'reload schema';
