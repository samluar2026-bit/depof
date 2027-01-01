-- «Base de datos con MySQL» sin login externo: tablas y filas en la base independiente de Depof.
create table if not exists public.depof_mysql_tables (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  name text not null check (name ~ '^[a-z_][a-z0-9_]{0,39}$'),
  columns jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (space_id, name)
);
create table if not exists public.depof_mysql_rows (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.depof_mysql_tables(id) on delete cascade,
  space_id uuid not null references public.spaces(id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 70000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists depof_mysql_rows_table_idx on public.depof_mysql_rows(table_id, created_at);
alter table public.depof_mysql_tables enable row level security;
alter table public.depof_mysql_rows enable row level security;
revoke all on public.depof_mysql_tables, public.depof_mysql_rows from anon, authenticated;
grant all on public.depof_mysql_tables, public.depof_mysql_rows to service_role;
