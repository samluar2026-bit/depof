-- API keys por espacio en el proyecto central de Depof (gcvxwimitqytrracyjlt).
-- Solo la Edge Function con service_role puede leer o escribir estos valores.
create table if not exists public.depof_api_keys (
  id uuid primary key default gen_random_uuid(),
  space_id text not null,
  name text not null check (name ~ '^[A-Z][A-Z0-9_]{0,99}$'),
  value text not null check (length(value) between 1 and 8192),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (space_id, name)
);

alter table public.depof_api_keys enable row level security;
revoke all on table public.depof_api_keys from anon, authenticated;
drop policy if exists "depof_api_keys_no_client_access" on public.depof_api_keys;
create policy "depof_api_keys_no_client_access"
  on public.depof_api_keys for all to anon, authenticated
  using (false) with check (false);

create or replace function public.depof_api_keys_touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists depof_api_keys_touch_updated_at on public.depof_api_keys;
create trigger depof_api_keys_touch_updated_at
before update on public.depof_api_keys
for each row execute function public.depof_api_keys_touch_updated_at();

notify pgrst, 'reload schema';
