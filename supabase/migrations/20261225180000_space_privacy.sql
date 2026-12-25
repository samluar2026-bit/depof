-- Privacidad opcional de los espacios.
alter table public.spaces
  add column if not exists is_private boolean not null default false;
