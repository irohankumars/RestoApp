begin;

alter table public.restaurants
  add column opens_at time(0),
  add column closes_at time(0),
  add constraint restaurant_hours_pair check (
    (opens_at is null and closes_at is null) or
    (opens_at is not null and closes_at is not null and opens_at <> closes_at
      and opens_at < time '24:00' and closes_at < time '24:00')
  );

create function public.restaurant_hours(p_restaurant uuid)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select case when r.opens_at is not null then
    pg_catalog.jsonb_build_object('opens_at', left(r.opens_at::text, 5), 'closes_at', left(r.closes_at::text, 5))
  end
  from public.restaurants r
  where r.id = p_restaurant and exists (
    select 1 from public.restaurant_members m
    where m.user_id = (select auth.uid()) and m.restaurant_id = r.id and m.role = 'owner' and m.is_active
  );
$$;

create function public.save_restaurant_hours(p_restaurant uuid, p_opens time, p_closes time)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.restaurant_members m
  where m.user_id = (select auth.uid()) and m.restaurant_id = p_restaurant and m.role = 'owner' and m.is_active
  for share;
  if not found then raise exception 'Active owner membership required' using errcode = '42501'; end if;
  update public.restaurants set opens_at = p_opens, closes_at = p_closes, updated_at = now()
  where id = p_restaurant;
end;
$$;

revoke all on function public.restaurant_hours(uuid), public.save_restaurant_hours(uuid, time, time)
  from public, anon, authenticated;
grant execute on function public.restaurant_hours(uuid), public.save_restaurant_hours(uuid, time, time)
  to authenticated;

commit;
