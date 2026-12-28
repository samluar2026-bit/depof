create table if not exists public.space_change_requests (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  author_name text not null check (char_length(btrim(author_name)) between 1 and 40),
  summary text not null check (char_length(btrim(summary)) between 1 and 240),
  operations jsonb not null check (jsonb_typeof(operations) = 'array' and jsonb_array_length(operations) between 1 and 500),
  status text not null default 'pending' check (status in ('pending','approved')),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists space_change_requests_space_created_idx on public.space_change_requests(space_id, created_at desc);
alter table public.space_change_requests enable row level security;
drop policy if exists space_change_requests_public_access on public.space_change_requests;
drop policy if exists space_change_requests_read_public on public.space_change_requests;
create policy space_change_requests_read_public on public.space_change_requests for select to anon, authenticated using (true);
revoke all on public.space_change_requests from anon, authenticated;
grant select on public.space_change_requests to anon, authenticated;

create or replace function public.review_space_change(p_request_id uuid, p_reviewer text, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_request public.space_change_requests%rowtype;
  v_owner text;
  v_is_owner boolean;
  v_is_collaborator boolean;
  v_op jsonb;
  v_file public.files%rowtype;
  v_path text;
begin
  select * into v_request from public.space_change_requests where id=p_request_id for update;
  if not found then raise exception 'La solicitud ya no existe.'; end if;
  select owner_name into v_owner from public.spaces where id=v_request.space_id;
  v_is_owner := lower(trim(coalesce(v_owner,'')))=lower(trim(coalesce(p_reviewer,'')));
  select exists(select 1 from public.members where space_id=v_request.space_id and status='approved' and lower(trim(user_name))=lower(trim(coalesce(p_reviewer,'')))) into v_is_collaborator;
  if p_action='delete' then
    if not v_is_owner and not v_is_collaborator then raise exception 'No tienes permiso para eliminar este cambio.'; end if;
    delete from public.space_change_requests where id=p_request_id; return;
  end if;
  if p_action<>'approve' or not v_is_owner then raise exception 'Solo el propietario puede autorizar cambios.'; end if;
  if v_request.status<>'pending' then raise exception 'Este cambio ya fue revisado.'; end if;
  for v_op in select value from jsonb_array_elements(v_request.operations) loop
    v_path:=v_op->>'path';
    if v_path is null or length(trim(v_path))=0 then raise exception 'Ruta de archivo no válida.'; end if;
    if v_op->>'action'='update' then
      select * into v_file from public.files where space_id=v_request.space_id and path=v_path and not is_folder for update;
      if not found then raise exception 'No existe el archivo %.',v_path; end if;
      update public.files f set
        versions=case when f.version_initialized then (
          select coalesce(jsonb_agg(item order by ordinal),'[]'::jsonb)
          from jsonb_array_elements(coalesce(f.versions,'[]'::jsonb)||jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'content',f.content,'created_at',now()))) with ordinality entries(item,ordinal)
          where ordinal>greatest(jsonb_array_length(coalesce(f.versions,'[]'::jsonb))+1-50,0)
        ) else coalesce(f.versions,'[]'::jsonb) end,
        content=coalesce(v_op->>'content',''),version_initialized=true,updated_at=now()
      where f.id=v_file.id;
    elsif v_op->>'action'='create' then
      if exists(select 1 from public.files where space_id=v_request.space_id and path=v_path) then raise exception 'La ruta % ya existe.',v_path; end if;
      insert into public.files(space_id,path,is_folder,content,version_initialized)
      values(v_request.space_id,v_path,coalesce((v_op->>'is_folder')::boolean,false),coalesce(v_op->>'content',''),not coalesce((v_op->>'is_folder')::boolean,false));
    elsif v_op->>'action'='delete' then
      delete from public.files where space_id=v_request.space_id and (path=v_path or left(path,length(v_path)+1)=v_path||'/');
    else raise exception 'Tipo de operación no admitido.';
    end if;
  end loop;
  update public.space_change_requests set status='approved',reviewed_by=p_reviewer,reviewed_at=now() where id=p_request_id;
end; $$;
revoke all on function public.review_space_change(uuid,text,text) from public;
grant execute on function public.review_space_change(uuid,text,text) to anon,authenticated;

create or replace function public.submit_space_change(p_space_id uuid,p_author_name text,p_summary text,p_operations jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_owner text; v_request_id uuid;
begin
  if p_author_name is null or length(trim(p_author_name))<1 or length(trim(p_author_name))>40 then raise exception 'Nombre no válido.'; end if;
  if p_summary is null or length(trim(p_summary))<1 or length(trim(p_summary))>240 then raise exception 'Descripción no válida.'; end if;
  if jsonb_typeof(p_operations)<>'array' or jsonb_array_length(p_operations)<1 or jsonb_array_length(p_operations)>500 then raise exception 'Lista de cambios no válida.'; end if;
  select owner_name into v_owner from public.spaces where id=p_space_id;
  if not found then raise exception 'El espacio no existe.'; end if;
  if lower(trim(v_owner))<>lower(trim(p_author_name)) and not exists(select 1 from public.members where space_id=p_space_id and status='approved' and lower(trim(user_name))=lower(trim(p_author_name))) then
    raise exception 'Solo el propietario y los colaboradores autorizados pueden publicar cambios.';
  end if;
  insert into public.space_change_requests(space_id,author_name,summary,operations)
  values(p_space_id,trim(p_author_name),trim(p_summary),p_operations)
  returning id into v_request_id;
  return v_request_id;
end; $$;
revoke all on function public.submit_space_change(uuid,text,text,jsonb) from public;
grant execute on function public.submit_space_change(uuid,text,text,jsonb) to anon,authenticated;
