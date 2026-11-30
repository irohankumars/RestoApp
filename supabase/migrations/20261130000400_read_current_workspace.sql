begin;

alter table public.restaurants
  add column timezone text not null default 'Asia/Kolkata',
  add column logo text;

create function public.read_current_workspace()
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'profile', pg_catalog.jsonb_build_object('full_name', p.full_name, 'email', p.email),
    'membership', active.membership,
    'hasMembership', exists (
      select 1 from public.restaurant_members as m where m.user_id = p.id
    )
  )
  from public.profiles as p
  left join lateral (
    select pg_catalog.jsonb_build_object(
      'role', m.role,
      'restaurant', pg_catalog.jsonb_build_object(
        'id', r.id, 'name', r.name, 'restaurant_type', r.restaurant_type,
        'phone', r.phone, 'address', r.address, 'timezone', r.timezone, 'logo', r.logo
      )
    ) as membership
    from public.restaurant_members as m
    join public.restaurants as r on r.id = m.restaurant_id
    where m.user_id = p.id and m.is_active
    order by m.role, r.id
    limit 1
  ) as active on true
  where p.id = (select auth.uid());
$$;

revoke all on function public.read_current_workspace() from public, anon, authenticated;
grant execute on function public.read_current_workspace() to authenticated;

commit;
