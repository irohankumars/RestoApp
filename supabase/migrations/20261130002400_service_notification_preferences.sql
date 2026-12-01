begin;
create table public.service_notification_preferences (
 restaurant_id uuid not null,
 recipient uuid not null,
 disabled_categories text[] not null default '{}'
   check (disabled_categories <@ array['ready','cancelled','extended','delayed','attention']::text[]),
 primary key (restaurant_id,recipient),
 foreign key (restaurant_id,recipient) references public.restaurant_members(restaurant_id,user_id)
);
alter table public.service_notification_preferences enable row level security;
revoke all on public.service_notification_preferences from public,anon,authenticated;
grant select,insert on public.service_notification_preferences to authenticated;
grant update(disabled_categories) on public.service_notification_preferences to authenticated;
create policy own_service_preferences on public.service_notification_preferences to authenticated
using (recipient=(select auth.uid()) and exists(select from public.restaurant_members m
 where m.restaurant_id=service_notification_preferences.restaurant_id
 and m.user_id=service_notification_preferences.recipient and m.is_active));

create function public.apply_service_notification_preferences() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.service_notification_preferences p where p.restaurant_id=new.restaurant_id
   and p.recipient=new.recipient and new.category=any(p.disabled_categories)) then return null;end if;
 return new;
end $$;
revoke all on function public.apply_service_notification_preferences() from public,anon,authenticated;
create trigger apply_service_notification_preferences before insert on public.service_notifications
for each row execute function public.apply_service_notification_preferences();

create function public.save_service_notification_preferences(r uuid, disabled text[]) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.restaurant_members m where m.restaurant_id=r
   and m.user_id=auth.uid() and m.is_active) then
   raise exception 'Active membership required' using errcode='42501';
 end if;
 insert into public.service_notification_preferences values(r,auth.uid(),disabled)
 on conflict(restaurant_id,recipient) do update set disabled_categories=excluded.disabled_categories;
end $$;
revoke all on function public.save_service_notification_preferences(uuid,text[]) from public,anon,authenticated;
grant execute on function public.save_service_notification_preferences(uuid,text[]) to authenticated;
commit;
