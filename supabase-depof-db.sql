-- Ejecuta esto UNA vez en el SQL Editor del proyecto Supabase gcvxwimitqytrracyjlt
-- (db.gcvxwimitqytrracyjlt.supabase.co). Crea la base de datos real de los espacios de Depof.

create table if not exists public.depof_db_tables (
  id uuid primary key default gen_random_uuid(),
  space_id text not null,
  name text not null check (name ~ '^[a-z_][a-z0-9_]{0,39}$'),
  columns jsonb not null default '[]'::jsonb check (jsonb_typeof(columns) = 'array' and pg_column_size(columns) < 20000),
  created_at timestamptz not null default now(),
  unique (space_id, name)
);

create table if not exists public.depof_db_rows (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.depof_db_tables(id) on delete cascade,
  space_id text not null,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists depof_db_rows_table_idx on public.depof_db_rows (table_id, created_at);
create index if not exists depof_db_rows_space_idx on public.depof_db_rows (space_id);

-- Cada fila siempre pertenece al mismo espacio que su tabla.
create or replace function public.depof_db_rows_fill()
returns trigger language plpgsql set search_path = public as $$
begin
  select t.space_id into new.space_id from public.depof_db_tables t where t.id = new.table_id;
  if new.space_id is null then raise exception 'Tabla no encontrada'; end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists depof_db_rows_fill on public.depof_db_rows;
create trigger depof_db_rows_fill before insert or update on public.depof_db_rows
for each row execute function public.depof_db_rows_fill();

-- Igual que el resto de Depof (entrada solo con nombre), las tablas están abiertas.
alter table public.depof_db_tables enable row level security;
alter table public.depof_db_rows enable row level security;
drop policy if exists "depof_db_tables abierto" on public.depof_db_tables;
create policy "depof_db_tables abierto" on public.depof_db_tables for all to anon, authenticated using (true) with check (true);
drop policy if exists "depof_db_rows abierto" on public.depof_db_rows;
create policy "depof_db_rows abierto" on public.depof_db_rows for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on public.depof_db_tables, public.depof_db_rows to anon, authenticated;

notify pgrst, 'reload schema';
