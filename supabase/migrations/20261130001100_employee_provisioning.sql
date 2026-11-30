begin;
create function public.attach_provisioned_waiter()
returns trigger language plpgsql security definer set search_path='' as $$
declare restaurant uuid;
declare owner_id uuid;
begin
  if not (coalesce(new.raw_app_meta_data, '{}'::jsonb) ? 'restoapp_waiter') then return new; end if;
  restaurant := (new.raw_app_meta_data #>> '{restoapp_waiter,restaurant}')::uuid;
  owner_id := (new.raw_app_meta_data #>> '{restoapp_waiter,owner}')::uuid;
  perform 1 from public.restaurant_members m
    where m.restaurant_id=restaurant and m.user_id=owner_id and m.role='owner' and m.is_active for share;
  if not found then raise exception 'Active owner membership required' using errcode='42501'; end if;
  insert into public.restaurant_members(restaurant_id,user_id,role)
    values(restaurant,new.id,'server');
  return new;
end $$;
revoke all on function public.attach_provisioned_waiter() from public,anon,authenticated;
create trigger restoapp_waiter_membership after insert on auth.users
  for each row execute function public.attach_provisioned_waiter();

create function public.owner_can_manage_waiter(p_restaurant uuid,p_waiter uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from public.restaurant_members m where m.restaurant_id=p_restaurant
    and m.user_id=auth.uid() and m.role='owner' and m.is_active)
  and (p_waiter is null or (
    p_waiter <> auth.uid() and exists(select from public.restaurant_members m where m.restaurant_id=p_restaurant
      and m.user_id=p_waiter and m.role='server')
    and not exists(select from public.restaurant_members m where m.user_id=p_waiter and m.restaurant_id<>p_restaurant)
  ))
$$;
revoke all on function public.owner_can_manage_waiter(uuid,uuid) from public,anon,authenticated;
grant execute on function public.owner_can_manage_waiter(uuid,uuid) to authenticated;

create function public.sync_auth_profile_name()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.profiles set full_name=left(btrim(coalesce(new.raw_user_meta_data->>'full_name','')),100),updated_at=now()
    where id=new.id;
  return new;
end $$;
revoke all on function public.sync_auth_profile_name() from public,anon,authenticated;
create trigger restoapp_auth_profile_name after update of raw_user_meta_data on auth.users
  for each row when (old.raw_user_meta_data is distinct from new.raw_user_meta_data)
  execute function public.sync_auth_profile_name();
commit;
