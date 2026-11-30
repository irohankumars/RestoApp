begin;

create function public.restaurant_employee_roster(p_restaurant uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  if not exists (
    select 1 from public.restaurant_members m
    where m.restaurant_id = p_restaurant and m.user_id = actor and m.role = 'owner' and m.is_active
  ) then
    raise exception 'Active owner membership required' using errcode = '42501';
  end if;

  return pg_catalog.jsonb_build_object('actor', actor, 'employees', (
    select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', m.id, 'user_id', p.id, 'full_name', p.full_name, 'email', p.email,
      'role', m.role, 'is_active', case when m.is_active then 1 else 0 end
    ) order by lower(p.full_name), p.id), '[]'::jsonb)
    from public.restaurant_members m
    join public.profiles p on p.id = m.user_id
    where m.restaurant_id = p_restaurant
  ));
end;
$$;

revoke all on function public.restaurant_employee_roster(uuid) from public, anon, authenticated;
grant execute on function public.restaurant_employee_roster(uuid) to authenticated;

commit;
