-- TinyFish en Depof: sesiones de Chromium remoto y topes diarios para no gastar de más.
create table if not exists public.tinyfish_sessions (
  session_id text primary key,
  space_id text not null,
  cdp_url text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now()
);
create index if not exists tinyfish_sessions_space_idx on public.tinyfish_sessions (space_id, last_used_at desc);
alter table public.tinyfish_sessions enable row level security; -- sin políticas: solo la Edge Function (service role)

create table if not exists public.tinyfish_usage (
  day date not null default (now() at time zone 'utc')::date,
  kind text not null,
  count integer not null default 0,
  primary key (day, kind)
);
alter table public.tinyfish_usage enable row level security;

create or replace function public.tinyfish_take(p_kind text, p_max integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare v integer;
begin
  insert into public.tinyfish_usage(day, kind, count) values ((now() at time zone 'utc')::date, p_kind, 1)
  on conflict (day, kind) do update set count = public.tinyfish_usage.count + 1
  where public.tinyfish_usage.count < p_max
  returning count into v;
  return v is not null;
end $$;
revoke all on function public.tinyfish_take(text, integer) from public, anon, authenticated;
