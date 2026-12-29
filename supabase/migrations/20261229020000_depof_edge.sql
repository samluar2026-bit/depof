-- Edge Functions y Edge Secrets por espacio (Supabase secundario de Depof).
-- Sin políticas: solo el servidor de Depof (service role) y la función depof-edge-run las leen.
create table if not exists public.depof_edge_functions (
  id uuid primary key default gen_random_uuid(),
  space_id text not null,
  name text not null check (name ~ '^[a-z][a-z0-9-]{0,39}$'),
  code text not null default '' check (length(code) <= 100000),
  deployed_code text check (deployed_code is null or length(deployed_code) <= 100000),
  deployed_at timestamptz,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (space_id, name)
);
create table if not exists public.depof_edge_secrets (
  id uuid primary key default gen_random_uuid(),
  space_id text not null,
  name text not null check (name ~ '^[A-Z][A-Z0-9_]{0,63}$'),
  value text not null check (length(value) between 1 and 8192),
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (space_id, name)
);
alter table public.depof_edge_functions enable row level security;
alter table public.depof_edge_secrets enable row level security;
revoke all on public.depof_edge_functions from anon, authenticated;
revoke all on public.depof_edge_secrets from anon, authenticated;
