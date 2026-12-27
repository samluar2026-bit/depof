-- Estado remoto del mantenimiento de la pantalla de entrada de Depof.
-- La tabla es de solo lectura para clientes públicos; los cambios se hacen desde Supabase.
create table if not exists public.depof_maintenance (
  id smallint primary key default 1 check (id = 1),
  is_active boolean not null default true,
  message text not null default 'Estamos trabajando en el inicio de sesión.',
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  updated_at timestamptz not null default now(),
  constraint depof_maintenance_valid_window check (ends_at > started_at)
);

alter table public.depof_maintenance enable row level security;
revoke all on table public.depof_maintenance from anon, authenticated;
grant select on table public.depof_maintenance to anon, authenticated;
drop policy if exists "Public can read maintenance state" on public.depof_maintenance;
create policy "Public can read maintenance state"
  on public.depof_maintenance
  for select
  to anon, authenticated
  using (true);

insert into public.depof_maintenance
  (id, is_active, message, started_at, ends_at, updated_at)
values
  (1, true, 'Estamos trabajando en el inicio de sesión.', now(), now() + interval '1000 seconds', now())
on conflict (id) do nothing;
