-- File history is stored on the existing files row so it inherits the
-- same row-level security policies and space permissions as the file itself.
alter table public.files
  add column if not exists versions jsonb not null default '[]'::jsonb,
  add column if not exists version_initialized boolean not null default false;

-- Existing files become the initial baseline, so their first edit is recoverable.
update public.files
set version_initialized = true
where is_folder = false;

create or replace function public.save_file_version(
  p_file_id uuid,
  p_space_id uuid,
  p_content text
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.files as f
  set
    versions = case
      when f.version_initialized and f.content is distinct from p_content then (
        select coalesce(jsonb_agg(v.value order by v.ordinality), '[]'::jsonb)
        from jsonb_array_elements(
          f.versions || jsonb_build_array(
            jsonb_build_object(
              'id', gen_random_uuid()::text,
              'content', f.content,
              'created_at', now()
            )
          )
        ) with ordinality as v(value, ordinality)
        where v.ordinality > greatest(jsonb_array_length(f.versions) - 49, 0)
      )
      else f.versions
    end,
    version_initialized = true,
    content = p_content,
    updated_at = now()
  where f.id = p_file_id
    and f.space_id = p_space_id;

  if not found then
    raise exception using
      errcode = 'P0002',
      message = 'File not found or not editable';
  end if;
end;
$$;

revoke all on function public.save_file_version(uuid, uuid, text) from public;
grant execute on function public.save_file_version(uuid, uuid, text) to anon, authenticated;
