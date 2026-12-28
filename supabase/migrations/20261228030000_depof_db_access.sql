-- Base de datos de Depof (proyecto secundario gcvxwimitqytrracyjlt): RLS automático por tabla.
-- access = 'publica'  → la web del espacio lee y escribe (como antes, valor por defecto)
--          'lectura'  → la web solo lee; escribir solo desde el editor de Depof (servidor)
--          'privada'  → la web no puede leer ni escribir; solo el editor de Depof (servidor)
alter table public.depof_db_tables add column if not exists access text not null default 'publica';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'depof_db_tables_access_chk') then
    alter table public.depof_db_tables add constraint depof_db_tables_access_chk check (access in ('publica', 'lectura', 'privada'));
  end if;
end $$;

create or replace function public.depof_db_access(p_table uuid)
returns text language sql stable security definer set search_path = public as $$
  select access from public.depof_db_tables where id = p_table
$$;
revoke all on function public.depof_db_access(uuid) from public;
grant execute on function public.depof_db_access(uuid) to anon, authenticated;

alter table public.depof_db_tables enable row level security;
alter table public.depof_db_rows enable row level security;

drop policy if exists "depof_db_tables abierto" on public.depof_db_tables;
drop policy if exists "depof_db_tables leer" on public.depof_db_tables;
drop policy if exists "depof_db_tables crear" on public.depof_db_tables;
drop policy if exists "depof_db_tables editar" on public.depof_db_tables;
drop policy if exists "depof_db_tables borrar" on public.depof_db_tables;
create policy "depof_db_tables leer" on public.depof_db_tables for select to anon, authenticated using (true);
create policy "depof_db_tables crear" on public.depof_db_tables for insert to anon, authenticated with check (access = 'publica');
create policy "depof_db_tables editar" on public.depof_db_tables for update to anon, authenticated using (access = 'publica') with check (access = 'publica');
create policy "depof_db_tables borrar" on public.depof_db_tables for delete to anon, authenticated using (access = 'publica');

drop policy if exists "depof_db_rows abierto" on public.depof_db_rows;
drop policy if exists "depof_db_rows leer" on public.depof_db_rows;
drop policy if exists "depof_db_rows crear" on public.depof_db_rows;
drop policy if exists "depof_db_rows editar" on public.depof_db_rows;
drop policy if exists "depof_db_rows borrar" on public.depof_db_rows;
create policy "depof_db_rows leer" on public.depof_db_rows for select to anon, authenticated using (public.depof_db_access(table_id) in ('publica', 'lectura'));
create policy "depof_db_rows crear" on public.depof_db_rows for insert to anon, authenticated with check (public.depof_db_access(table_id) = 'publica');
create policy "depof_db_rows editar" on public.depof_db_rows for update to anon, authenticated using (public.depof_db_access(table_id) = 'publica') with check (public.depof_db_access(table_id) = 'publica');
create policy "depof_db_rows borrar" on public.depof_db_rows for delete to anon, authenticated using (public.depof_db_access(table_id) = 'publica');

notify pgrst, 'reload schema';
