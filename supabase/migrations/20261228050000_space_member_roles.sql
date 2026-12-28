-- Roles de colaboradores (Supabase independiente de Depof, gcvxwimitqytrracyjlt).
-- El dueño propone un nombre de rol (el colaborador debe aceptarlo) y fija permisos.
-- Solo se escribe desde la Edge Function depof-roles (comprueba dueño/colaborador en la base oficial).
create table if not exists public.space_member_roles (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null,
  member_name text not null check (char_length(btrim(member_name)) between 1 and 100),
  member_key text not null,
  role_name text check (role_name is null or char_length(role_name) between 1 and 30),
  proposed_name text check (proposed_name is null or char_length(proposed_name) between 1 and 30),
  status text not null default 'none' check (status in ('none','pending','accepted','rejected')),
  permissions jsonb not null default '{}'::jsonb,
  perms_notice boolean not null default false,
  owner_notice text,
  updated_at timestamptz not null default now(),
  unique (space_id, member_key)
);
create index if not exists space_member_roles_space_idx on public.space_member_roles(space_id);
alter table public.space_member_roles enable row level security;
drop policy if exists space_member_roles_read on public.space_member_roles;
create policy space_member_roles_read on public.space_member_roles for select to anon, authenticated using (true);
revoke all on public.space_member_roles from anon, authenticated;
grant select on public.space_member_roles to anon, authenticated;
notify pgrst, 'reload schema';
