begin;
create or replace function public.historical_service(r uuid, first_day date default null, last_day date default null, order_key uuid default null, visit_key uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caller uuid:=auth.uid(); zone text; member_role public.restaurant_role; today date; low timestamptz; high timestamptz;
begin
 select m.role,a.timezone into member_role,zone from public.restaurant_members m join public.restaurants a on a.id=m.restaurant_id
 where m.restaurant_id=r and m.user_id=caller and m.is_active;
 if not found then raise exception 'Active membership required' using errcode='42501';end if;
 today:=(now() at time zone zone)::date;
 first_day:=coalesce(first_day,today); last_day:=coalesce(last_day,today);
 if first_day>last_day or last_day-first_day>366 then raise exception 'Invalid reporting range';end if;
 if member_role='server' and order_key is null and visit_key is null then first_day:=today;last_day:=today;end if;
 low:=first_day::timestamp at time zone zone;
 high:=(last_day+1)::timestamp at time zone zone;
 return jsonb_build_object('timezone',zone,'sessions',coalesce((
   select jsonb_agg(jsonb_build_object('id',s.id,'table_id',s.table_id,'table',t.name,'guests',s.guests,
    'started',s.started_at,'ended',s.ended_at,'waiter',p.full_name,'waiterId',m.id,'orders',coalesce((
      select jsonb_agg(jsonb_build_object('id',o.id,'created',o.created_at,'actorId',o.actor_id,'actorName',(select full_name from public.profiles where id=o.actor_id),'items',coalesce((
        select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'price',i.price_paise,
          'ordered',i.ordered,'served',i.served,'cancelled',i.cancelled,'notes',i.notes) order by i.id)
        from public.restaurant_order_items i where i.restaurant_id=r and i.order_id=o.id),'[]')) order by o.created_at,o.id)
      from public.restaurant_orders o where o.restaurant_id=r and o.session_id=s.id and o.status='submitted'
      and (order_key is null or o.id=order_key)),'[]')) order by s.ended_at desc,s.id)
   from public.restaurant_table_sessions s join public.restaurant_tables t on t.restaurant_id=s.restaurant_id and t.id=s.table_id
   left join public.restaurant_members m on m.restaurant_id=s.restaurant_id and m.user_id=s.waiter_id
   left join public.profiles p on p.id=s.waiter_id
   where s.restaurant_id=r and s.status='completed' and (member_role='owner' or s.waiter_id=caller or exists(select from public.restaurant_orders a where a.restaurant_id=r and a.session_id=s.id and a.actor_id=caller and a.status='submitted') or exists(select from public.restaurant_quantity_events e join public.restaurant_order_items i on i.restaurant_id=e.restaurant_id and i.id=e.item_id join public.restaurant_orders a on a.restaurant_id=i.restaurant_id and a.id=i.order_id where a.restaurant_id=r and a.session_id=s.id and e.actor=caller))
   and ((order_key is null and visit_key is null and s.ended_at>=low and s.ended_at<high)
    or (visit_key is not null and s.id=visit_key)
    or (order_key is not null and exists(select from public.restaurant_orders o where o.restaurant_id=r and o.session_id=s.id and o.id=order_key and o.status='submitted')))
 ),'[]'));
end $$;
commit;
