-- «Activar notificaciones novedades»: suscripciones push, novedades y aviso al publicar una web.
-- (Ya aplicada en la base independiente gcvxwimitqytrracyjlt.)
create extension if not exists pg_net;

create table if not exists public.depof_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_name text,
  user_agent text,
  fail_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.depof_push_subscriptions enable row level security;
revoke all on public.depof_push_subscriptions from anon, authenticated;

create table if not exists public.depof_news (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'novedad' check (kind in ('novedad','publicacion')),
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 400),
  url text,
  space_id uuid,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  sent_count int not null default 0
);
alter table public.depof_news enable row level security;
revoke all on public.depof_news from anon, authenticated;
grant select on public.depof_news to anon, authenticated;
drop policy if exists "depof_news_public_read" on public.depof_news;
create policy "depof_news_public_read" on public.depof_news for select to anon, authenticated using (true);
create index if not exists depof_news_space_idx on public.depof_news (space_id, created_at desc);

create table if not exists public.depof_push_config (
  id int primary key default 1 check (id = 1),
  vapid_public text,
  vapid_private text,
  dispatch_token text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  updated_at timestamptz not null default now()
);
alter table public.depof_push_config enable row level security;
revoke all on public.depof_push_config from anon, authenticated;
insert into public.depof_push_config (id) values (1) on conflict (id) do nothing;

create or replace function public.depof_news_on_publish()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.domain is not null and new.domain <> '' and new.domain is distinct from old.domain
     and coalesce(new.is_private, false) = false
     and not exists (select 1 from public.depof_news n where n.space_id = new.id and n.created_at > now() - interval '10 minutes') then
    insert into public.depof_news (kind, title, body, url, space_id)
    values ('publicacion', 'Nueva web publicada en Depof 🚀',
            left(coalesce(new.name, 'Una web') || ' de ' || coalesce(new.owner_name, 'alguien') || ' ya está en línea.', 400),
            'https://depof.lovable.app/p/' || new.domain, new.id);
  end if;
  return new;
end $$;
drop trigger if exists depof_news_on_publish on public.spaces;
create trigger depof_news_on_publish after update of domain on public.spaces
  for each row execute function public.depof_news_on_publish();

create or replace function public.depof_news_dispatch()
returns trigger language plpgsql security definer set search_path = public as $$
declare tok text;
begin
  select dispatch_token into tok from public.depof_push_config where id = 1;
  perform net.http_post(
    url := 'https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-depof-dispatch', tok),
    body := jsonb_build_object('action', 'dispatch', 'newsId', new.id)
  );
  return new;
end $$;
drop trigger if exists depof_news_dispatch on public.depof_news;
create trigger depof_news_dispatch after insert on public.depof_news
  for each row execute function public.depof_news_dispatch();

revoke execute on function public.depof_news_on_publish() from public, anon, authenticated;
revoke execute on function public.depof_news_dispatch() from public, anon, authenticated;
