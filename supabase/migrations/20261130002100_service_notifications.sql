begin;
create table public.service_notifications (
 id uuid primary key default gen_random_uuid(),
 restaurant_id uuid not null,
 recipient uuid not null,
 category text not null,
 title text not null,
 message text not null,
 table_id uuid not null,
 event_key text not null,
 created_at timestamptz not null default now(),
 read_at timestamptz,
 unique(restaurant_id,recipient,event_key),
 foreign key (restaurant_id,recipient) references public.restaurant_members(restaurant_id,user_id)
);
alter table public.service_notifications enable row level security;
revoke all on public.service_notifications from public,anon,authenticated;
grant select on public.service_notifications to authenticated;
grant update(read_at) on public.service_notifications to authenticated;
create policy own_service_notification on public.service_notifications for all to authenticated
using (recipient=(select auth.uid()) and exists(select from public.restaurant_members m
 where m.restaurant_id=service_notifications.restaurant_id and m.user_id=service_notifications.recipient and m.is_active));

create function public.notify_service_event() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.destination not in ('ready','cancelled') then return new; end if;
 insert into public.service_notifications(restaurant_id,recipient,category,title,message,table_id,event_key)
 select s.restaurant_id,m.user_id,new.destination,
 case when new.destination='ready' then 'Food ready' else 'Order quantity cancelled' end,
 new.quantity::text || ' × ' || i.name,t.id,new.actor::text || ':' || new.request_id::text
 from public.restaurant_order_items i join public.restaurant_orders o on o.restaurant_id=i.restaurant_id and o.id=i.order_id
 join public.restaurant_table_sessions s on s.restaurant_id=o.restaurant_id and s.id=o.session_id
 join public.restaurant_tables t on t.restaurant_id=s.restaurant_id and t.id=s.table_id
 join public.restaurant_members m on m.restaurant_id=s.restaurant_id and m.is_active
 where i.restaurant_id=new.restaurant_id and i.id=new.item_id
 and ((new.destination='ready' and m.user_id=s.waiter_id) or (new.destination='cancelled' and m.role='owner'))
 on conflict (restaurant_id,recipient,event_key) do nothing;
 return new;
end $$;
revoke all on function public.notify_service_event() from public,anon,authenticated;
create trigger notify_service_event after insert on public.restaurant_quantity_events
for each row execute function public.notify_service_event();
alter publication supabase_realtime add table public.service_notifications;
commit;
