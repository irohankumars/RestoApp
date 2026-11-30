begin;
create trigger restoapp_waiter_membership_on_metadata
  after update of raw_app_meta_data on auth.users for each row
  when (not (coalesce(old.raw_app_meta_data,'{}'::jsonb) ? 'restoapp_waiter')
    and (coalesce(new.raw_app_meta_data,'{}'::jsonb) ? 'restoapp_waiter'))
  execute function public.attach_provisioned_waiter();

insert into public.restaurant_members(restaurant_id,user_id,role)
select owner_membership.restaurant_id,u.id,'server'
from auth.users u join public.restaurant_members owner_membership
  on owner_membership.restaurant_id::text=u.raw_app_meta_data#>>'{restoapp_waiter,restaurant}'
  and owner_membership.user_id::text=u.raw_app_meta_data#>>'{restoapp_waiter,owner}'
  and owner_membership.role='owner' and owner_membership.is_active
where not exists(select from public.restaurant_members m where m.user_id=u.id)
on conflict(restaurant_id,user_id) do nothing;
commit;
