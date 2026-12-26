create table if not exists public.tinyfish_conversations (
  id uuid primary key default gen_random_uuid(),
  space_id text not null check (length(trim(space_id)) between 1 and 128),
  title text not null default 'Nueva conversación',
  messages jsonb not null default '[]'::jsonb,
  status text not null default 'idle' check (status in ('idle', 'running', 'interrupted', 'error')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tinyfish_conversations_space_updated_idx
  on public.tinyfish_conversations (space_id, updated_at desc);
alter table public.tinyfish_conversations enable row level security;
drop policy if exists "tinyfish_conversations_open" on public.tinyfish_conversations;
create policy "tinyfish_conversations_open" on public.tinyfish_conversations
  for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on public.tinyfish_conversations to anon, authenticated;
