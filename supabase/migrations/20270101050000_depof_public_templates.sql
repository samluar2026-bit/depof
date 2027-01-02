-- Catálogo público de plantillas compartidas de Depof.
create table if not exists public.depof_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text not null check (char_length(btrim(description)) between 1 and 500),
  space_id uuid not null references public.spaces(id) on delete cascade,
  owner_name text not null,
  preview_url text not null,
  created_at timestamptz not null default now()
);
create index if not exists depof_templates_created_at_idx on public.depof_templates (created_at desc);
alter table public.depof_templates enable row level security;
drop policy if exists depof_templates_public_read on public.depof_templates;
drop policy if exists depof_templates_owner_insert on public.depof_templates;
drop policy if exists depof_templates_owner_delete on public.depof_templates;
create policy depof_templates_public_read on public.depof_templates for select to anon, authenticated using (true);
create policy depof_templates_owner_insert on public.depof_templates for insert to authenticated
with check (
  public.depof_owns_legacy_space(space_id)
  and lower(regexp_replace(btrim(owner_name), '\\s+', ' ', 'g')) = public.depof_current_identity_name_key()
);
create policy depof_templates_owner_delete on public.depof_templates for delete to authenticated
using (
  public.depof_owns_legacy_space(space_id)
  and lower(regexp_replace(btrim(owner_name), '\\s+', ' ', 'g')) = public.depof_current_identity_name_key()
);
grant select on public.depof_templates to anon, authenticated;
grant insert, delete on public.depof_templates to authenticated;
notify pgrst, 'reload schema';
