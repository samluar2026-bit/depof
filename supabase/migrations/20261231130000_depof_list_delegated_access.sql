create or replace function public.depof_list_accepted_account_access()
returns table(request_id uuid, requester_name text, space_ids uuid[])
language sql stable security definer set search_path = public, pg_temp as $$
  select r.id, r.requester_name, r.space_ids
  from public.depof_account_access_requests r
  where r.owner_user_id = (select auth.uid()) and r.status = 'accepted'
  order by r.decided_at desc nulls last
$$;
revoke all on function public.depof_list_accepted_account_access() from public, anon;
grant execute on function public.depof_list_accepted_account_access() to authenticated;
notify pgrst, 'reload schema';
