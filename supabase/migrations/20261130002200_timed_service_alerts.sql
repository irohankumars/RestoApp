begin;

create index service_notifications_recent
on public.service_notifications(restaurant_id,recipient,created_at desc);

create index service_notifications_unread
on public.service_notifications(restaurant_id,recipient,created_at desc) where read_at is null;

create table public.service_alert_thresholds (
 restaurant_id uuid primary key references public.restaurants(id),
 preparation_minutes integer not null default 20 check (preparation_minutes between 1 and 1440),
 ready_minutes integer not null default 5 check (ready_minutes between 1 and 1440),
 service_minutes integer not null default 60 check (service_minutes between 1 and 1440)
);
alter table public.service_alert_thresholds enable row level security;
revoke all on public.service_alert_thresholds from public,anon,authenticated;
grant select,insert,update on public.service_alert_thresholds to authenticated;
create policy owner_service_alert_thresholds on public.service_alert_thresholds to authenticated using (
 exists(select from public.restaurant_members m where m.restaurant_id=service_alert_thresholds.restaurant_id
 and m.user_id=(select auth.uid()) and m.is_active and m.role='owner')
);

create function public.scan_service_alerts() returns void
language plpgsql security definer set search_path='' as $$
begin
 insert into public.service_notifications(restaurant_id,recipient,category,title,message,table_id,event_key)
 select s.restaurant_id,m.user_id,event.category,event.title,t.name,t.id,event.event_key
 from public.restaurant_table_sessions s
 join public.restaurant_tables t on t.restaurant_id=s.restaurant_id and t.id=s.table_id
 join public.restaurant_members m on m.restaurant_id=s.restaurant_id and m.is_active
 left join public.service_alert_thresholds cfg on cfg.restaurant_id=s.restaurant_id
 cross join lateral (
  select 'extended'::text category,'Extended table service'::text title,'extended:'||s.id event_key
  where s.started_at <= now()-make_interval(mins=>coalesce(cfg.service_minutes,60))
  and (m.role='owner' or m.user_id=s.waiter_id)
  union all
  select 'delayed','Order preparation delayed','delayed:'||o.id
  from public.restaurant_orders o
  where o.restaurant_id=s.restaurant_id and o.session_id=s.id and o.status='submitted'
  and o.created_at <= now()-make_interval(mins=>coalesce(cfg.preparation_minutes,20))
  and (m.role='owner' or m.user_id=s.waiter_id)
  and exists(select from public.restaurant_order_items i where i.restaurant_id=o.restaurant_id
    and i.order_id=o.id and i.pending+i.preparing>0)
  union all
  select 'attention','Ready food needs serving','attention:'||i.id
  from public.restaurant_orders o join public.restaurant_order_items i
    on i.restaurant_id=o.restaurant_id and i.order_id=o.id
  where o.restaurant_id=s.restaurant_id and o.session_id=s.id and o.status='submitted' and i.ready>0
  and m.user_id=s.waiter_id
  and (select max(e.created_at) from public.restaurant_quantity_events e
    where e.restaurant_id=i.restaurant_id and e.item_id=i.id and e.destination='ready')
      <= now()-make_interval(mins=>coalesce(cfg.ready_minutes,5))
 ) event
 where s.status='active' and not exists(select from public.service_notifications n
   where n.restaurant_id=s.restaurant_id and n.recipient=m.user_id and n.event_key=event.event_key)
 order by s.started_at,s.id,m.user_id,event.event_key limit 250
 on conflict(restaurant_id,recipient,event_key) do nothing;
end $$;
revoke all on function public.scan_service_alerts() from public,anon,authenticated;

do $$
begin
 if exists(select from pg_extension where extname='pg_cron') then
   perform cron.schedule('restoapp-service-alerts','* * * * *','select public.scan_service_alerts()');
 end if;
end $$;
commit;
