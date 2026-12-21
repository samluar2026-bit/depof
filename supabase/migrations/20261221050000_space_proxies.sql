-- Configuración del proxy por espacio, en la base OFICIAL de Depof (no en gcvxwimitqytrracyjlt).
-- Cada fila pertenece a un espacio real de public.spaces; no se crean espacios nuevos.
create table if not exists public.space_proxies (
  space_id uuid primary key references public.spaces(id) on delete cascade,
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.space_proxies enable row level security;
revoke all on table public.space_proxies from anon, authenticated;
grant all on table public.space_proxies to service_role;
drop policy if exists "space_proxies_no_client_access" on public.space_proxies;
create policy "space_proxies_no_client_access"
  on public.space_proxies for all to anon, authenticated
  using (false) with check (false);

create or replace function public.space_proxies_touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists space_proxies_touch_updated_at on public.space_proxies;
create trigger space_proxies_touch_updated_at
before update on public.space_proxies
for each row execute function public.space_proxies_touch_updated_at();

-- Habilita el proxy para el espacio real de prueba, solo si existe en public.spaces.
insert into public.space_proxies (space_id, enabled)
select id, true from public.spaces where id = 'bbf61209-b1e4-4edf-9b31-08b8eb4e6f1b'
on conflict (space_id) do update set enabled = excluded.enabled;

notify pgrst, 'reload schema';
