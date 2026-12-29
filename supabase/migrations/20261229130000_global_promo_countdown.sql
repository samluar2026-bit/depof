-- Contador único global de la oferta Pro. Se inicia una sola vez al primer acceso.
create table if not exists public.depof_global_promo_countdown (
  id integer primary key default 1 check (id = 1),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '8 hours')
);

alter table public.depof_global_promo_countdown enable row level security;
revoke all on public.depof_global_promo_countdown from anon, authenticated;
