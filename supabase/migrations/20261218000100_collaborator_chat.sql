-- Chat y señalización WebRTC de Depof. Acceso temporal por nombre, sin autenticación.
-- space_id es texto porque la aplicación actual identifica sus espacios con IDs propios.
create table if not exists public.collab_messages (
  id uuid primary key default gen_random_uuid(),
  space_id text not null check (length(trim(space_id)) between 1 and 128),
  sender_name text not null check (length(trim(sender_name)) between 1 and 40),
  recipient_name text not null check (length(trim(recipient_name)) between 1 and 40),
  body text not null check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists collab_messages_space_pair_idx
  on public.collab_messages(space_id, sender_name, recipient_name, created_at);
create table if not exists public.collab_calls (
  id uuid primary key default gen_random_uuid(),
  space_id text not null check (length(trim(space_id)) between 1 and 128),
  caller_name text not null check (length(trim(caller_name)) between 1 and 40),
  callee_name text not null check (length(trim(callee_name)) between 1 and 40),
  status text not null default 'ringing' check (status in ('ringing','accepted','ended')),
  offer jsonb,
  answer jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists collab_calls_space_status_idx
  on public.collab_calls(space_id, status, updated_at desc);
alter table public.collab_messages enable row level security;
alter table public.collab_calls enable row level security;
drop policy if exists "collab_messages_open" on public.collab_messages;
create policy "collab_messages_open" on public.collab_messages
  for all to anon, authenticated using (true) with check (true);
drop policy if exists "collab_calls_open" on public.collab_calls;
create policy "collab_calls_open" on public.collab_calls
  for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on public.collab_messages, public.collab_calls to anon, authenticated;
