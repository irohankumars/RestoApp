begin;
alter table public.restaurant_order_items add column notes text not null default '' check(length(notes)<=500);
create table public.restaurant_quantity_events(
 restaurant_id uuid not null, item_id uuid not null, actor uuid not null, request_id uuid not null,
 source text not null, destination text not null, quantity integer not null, reason text,
 created_at timestamptz not null default now(),
 primary key(restaurant_id,actor,request_id),
 foreign key(restaurant_id,item_id) references public.restaurant_order_items(restaurant_id,id)
);
alter table public.restaurant_quantity_events enable row level security;
revoke all on public.restaurant_quantity_events from public,anon,authenticated;

create function public.submit_service_order(r uuid,t uuid,request uuid,guests integer,lines jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); role_name public.restaurant_role; visit public.restaurant_table_sessions;
order_id uuid; existing_table uuid; capacity integer; line jsonb; item public.restaurant_menu_items; qty integer;
begin
 select role into role_name from public.restaurant_members where restaurant_id=r and user_id=caller and is_active for share;
 if not found then raise exception 'Active membership required' using errcode='42501'; end if;
 if request is null or jsonb_typeof(lines) is distinct from 'array' then raise exception 'Invalid order';end if;
 if jsonb_array_length(lines) not between 1 and 80 then raise exception 'Select between 1 and 80 items';end if;
 perform pg_advisory_xact_lock(hashtextextended(r::text||':'||caller::text||':'||request::text,0));
 select o.id,s.table_id into order_id,existing_table from public.restaurant_orders o join public.restaurant_table_sessions s
 on s.restaurant_id=o.restaurant_id and s.id=o.session_id where o.restaurant_id=r and o.actor_id=caller and o.request_id=request;
 if found then
  if existing_table is distinct from t then raise exception 'Request already used';end if;
  return order_id;
 end if;
 select seats into capacity from public.restaurant_tables tb where tb.restaurant_id=r and tb.id=t and tb.active and exists(select from public.restaurant_sections c where c.restaurant_id=r and c.id=tb.section_id and c.active) for update;
 if not found then raise exception 'Table unavailable';end if;
 select * into visit from public.restaurant_table_sessions where restaurant_id=r and table_id=t and status='active' for update;
 if found then
  if role_name<>'owner' and visit.waiter_id is distinct from caller then raise exception 'Table already assigned' using errcode='42501';end if;
  if guests is not null then raise exception 'Table already occupied' using errcode='23505';end if;
 else
  if role_name<>'server' or guests is null or guests not between 1 and capacity then raise exception 'A waiter and valid guest count are required';end if;
  insert into public.restaurant_table_sessions(restaurant_id,table_id,waiter_id,guests)
  values(r,t,caller,guests) returning * into visit;
 end if;
 insert into public.restaurant_orders(restaurant_id,session_id,actor_id,request_id,status)
 values(r,visit.id,caller,request,'submitted') returning id into order_id;
 for line in select value from jsonb_array_elements(lines) loop
  qty:=(line->>'quantity')::integer;
  if qty is null or qty not between 1 and 999 then raise exception 'Invalid quantity';end if;
  select i.* into item from public.restaurant_menu_items i join public.restaurant_menu_categories c
   on c.restaurant_id=i.restaurant_id and c.id=i.category_id
   where i.restaurant_id=r and i.id=(line->>'id')::uuid and i.active and i.available and not i.archived and c.active and not c.archived for share of i,c;
  if not found then raise exception 'An item is no longer available';end if;
  insert into public.restaurant_order_items(restaurant_id,order_id,menu_item_id,name,price_paise,ordered,pending,notes)
  values(r,order_id,item.id,item.name,item.price_paise,qty,qty,coalesce(line->>'notes',''));
 end loop;
 return order_id;
end $$;

create function public.change_service_quantity(r uuid,item uuid,request uuid,source text,destination text,qty integer,reason text default null)
returns void language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); role_name public.restaurant_role; visit public.restaurant_table_sessions; remaining integer;
begin
 select role into role_name from public.restaurant_members where restaurant_id=r and user_id=caller and is_active for share;
 if not found then raise exception 'Active membership required' using errcode='42501';end if;
 if request is null or qty is null or qty<1 or source is null or destination is null
 or not ((source='pending' and destination in ('preparing','cancelled')) or
 (source='preparing' and destination in ('ready','cancelled')) or (source='ready' and destination in ('served','cancelled')))
 or length(reason)>500 then raise exception 'Invalid quantity transition';end if;
 perform pg_advisory_xact_lock(hashtextextended(r::text||':'||caller::text||':'||request::text,0));
 if exists(select from public.restaurant_quantity_events where restaurant_id=r and restaurant_quantity_events.actor=auth.uid() and request_id=change_service_quantity.request) then return;end if;
 select s.* into visit from public.restaurant_table_sessions s join public.restaurant_orders o on o.restaurant_id=s.restaurant_id and o.session_id=s.id
 join public.restaurant_order_items i on i.restaurant_id=o.restaurant_id and i.order_id=o.id
 where s.restaurant_id=r and i.id=item and o.status='submitted' and s.status='active' for update of s;
 if not found or (role_name<>'owner' and visit.waiter_id is distinct from caller) then raise exception 'Session unavailable' using errcode='42501';end if;
 execute format('select %I from public.restaurant_order_items where restaurant_id=$1 and id=$2',source) into remaining using r,item;
 if remaining<qty then raise exception 'Quantity changed. Refresh and try again';end if;
 execute format('update public.restaurant_order_items set %1$I=%1$I-$3,%2$I=%2$I+$3,version=version+1 where restaurant_id=$1 and id=$2',source,destination) using r,item,qty;
 insert into public.restaurant_quantity_events values(r,item,caller,request,source,destination,qty,reason,now());
end $$;

create function public.close_service_session(r uuid,session_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare role_name public.restaurant_role; visit public.restaurant_table_sessions;
begin
 select role into role_name from public.restaurant_members where restaurant_id=r and user_id=auth.uid() and is_active for share;
 if not found then raise exception 'Active membership required' using errcode='42501';end if;
 select * into visit from public.restaurant_table_sessions where restaurant_id=r and id=session_id for update;
 if not found or (role_name<>'owner' and visit.waiter_id is distinct from auth.uid()) then raise exception 'Session unavailable' using errcode='42501';end if;
 if visit.status='completed' then return;end if;
 if visit.status<>'active' or exists(select from public.restaurant_orders o left join public.restaurant_order_items i on i.restaurant_id=o.restaurant_id and i.order_id=o.id
 where o.restaurant_id=r and o.session_id=visit.id and (o.status='draft' or (o.status='submitted' and i.pending+i.preparing+i.ready>0)))
 then raise exception 'Resolve all outstanding items before closing';end if;
 update public.restaurant_table_sessions set status='completed',ended_at=clock_timestamp() where restaurant_id=r and id=visit.id;
end $$;
revoke all on function public.submit_service_order(uuid,uuid,uuid,integer,jsonb),public.change_service_quantity(uuid,uuid,uuid,text,text,integer,text),public.close_service_session(uuid,uuid) from public,anon,authenticated;
grant execute on function public.submit_service_order(uuid,uuid,uuid,integer,jsonb),public.change_service_quantity(uuid,uuid,uuid,text,text,integer,text),public.close_service_session(uuid,uuid) to authenticated;
create function public.service_workspace(r uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caller uuid:=auth.uid(); role_name public.restaurant_role;
begin
 select role into role_name from public.restaurant_members where restaurant_id=r and user_id=caller and is_active;
 if not found then raise exception 'Active membership required' using errcode='42501';end if;
 return jsonb_build_object(
 'tables',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'seats',t.seats,
   'session',case when s.id is not null then jsonb_build_object('id',s.id,'waiter',p.full_name,'guests',s.guests,
   'started',s.started_at,'editable',role_name='owner' or s.waiter_id=caller) end) order by t.name,t.id)
   from public.restaurant_tables t join public.restaurant_sections c on c.restaurant_id=t.restaurant_id and c.id=t.section_id
   left join public.restaurant_table_sessions s on s.restaurant_id=t.restaurant_id and s.table_id=t.id and s.status='active'
   left join public.profiles p on p.id=s.waiter_id where t.restaurant_id=r and t.active and c.active),'[]'),
 'menu',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'category',c.name,'price',i.price_paise) order by c.display_order,i.display_order,i.id)
   from public.restaurant_menu_items i join public.restaurant_menu_categories c on c.restaurant_id=i.restaurant_id and c.id=i.category_id
   where i.restaurant_id=r and i.active and i.available and not i.archived and c.active and not c.archived),'[]'),
 'items',coalesce((select jsonb_agg(to_jsonb(i)-'restaurant_id'||jsonb_build_object('session',s.id) order by o.created_at,i.id)
   from public.restaurant_order_items i join public.restaurant_orders o on o.restaurant_id=i.restaurant_id and o.id=i.order_id
   join public.restaurant_table_sessions s on s.restaurant_id=o.restaurant_id and s.id=o.session_id
   where i.restaurant_id=r and o.status='submitted' and s.status='active' and (role_name='owner' or s.waiter_id=caller)),'[]'));
end $$;
revoke all on function public.service_workspace(uuid) from public,anon,authenticated;
grant execute on function public.service_workspace(uuid) to authenticated;
commit;