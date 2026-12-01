begin;

create function public.mark_service_occupied(r uuid, t uuid, request uuid, guests integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); capacity integer; previous public.restaurant_table_sessions;
begin
  perform 1 from public.restaurant_members m
  where m.restaurant_id=r and m.user_id=actor and m.is_active and m.role='server' for share;
  if not found then raise exception 'Active waiter membership required' using errcode='42501'; end if;
  if request is null or guests is null then raise exception 'A request and guest count are required'; end if;
  select tb.seats into capacity from public.restaurant_tables tb
  join public.restaurant_sections s on s.restaurant_id=tb.restaurant_id and s.id=tb.section_id
  where tb.restaurant_id=r and tb.id=t and tb.active and s.active for update of tb for share of s;
  if not found or guests not between 1 and capacity then raise exception 'Table unavailable or invalid guest count'; end if;
  select * into previous from public.restaurant_table_sessions where restaurant_id=r and id=request;
  if found then
    if previous.table_id=t and previous.waiter_id=actor and previous.guests=guests then return previous.id; end if;
    raise exception 'Request already used';
  end if;
  if not public.is_published_service_table(r,t) then raise exception 'Table is not on the published floor plan'; end if;
  if exists(select from public.restaurant_table_sessions where restaurant_id=r and table_id=t and status='active') then
    raise exception 'Table already occupied' using errcode='23505';
  end if;
  insert into public.restaurant_table_sessions(restaurant_id,id,table_id,waiter_id,guests)
  values(r,request,t,actor,guests);
  return request;
end $$;
revoke all on function public.mark_service_occupied(uuid,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.mark_service_occupied(uuid,uuid,uuid,integer) to authenticated;

create or replace function public.submit_service_order(r uuid,t uuid,request uuid,guests integer,lines jsonb)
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
  if guests is not null then raise exception 'Table already occupied' using errcode='23505';end if;
 else
  if not public.is_published_service_table(r,t) then raise exception 'Table is not on the published floor plan';end if;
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

create or replace function public.change_service_quantity(r uuid,item uuid,request uuid,source text,destination text,qty integer,reason text default null)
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
 if not found then raise exception 'Session unavailable' using errcode='42501';end if;
 execute format('select %I from public.restaurant_order_items where restaurant_id=$1 and id=$2',source) into remaining using r,item;
 if remaining<qty then raise exception 'Quantity changed. Refresh and try again';end if;
 execute format('update public.restaurant_order_items set %1$I=%1$I-$3,%2$I=%2$I+$3,version=version+1 where restaurant_id=$1 and id=$2',source,destination) using r,item,qty;
 insert into public.restaurant_quantity_events values(r,item,caller,request,source,destination,qty,reason,now());
end $$;

create or replace function public.service_workspace(r uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caller uuid:=auth.uid(); role_name public.restaurant_role;
begin
 select role into role_name from public.restaurant_members where restaurant_id=r and user_id=caller and is_active;
 if not found then raise exception 'Active membership required' using errcode='42501';end if;
 return jsonb_build_object(
 'tables',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'seats',t.seats,
   'session',case when s.id is not null then jsonb_build_object('id',s.id,'waiter',p.full_name,'guests',s.guests,
   'started',s.started_at,'editable',true,'can_close',role_name='owner' or s.waiter_id=caller) end) order by t.name,t.id)
   from public.restaurant_tables t join public.restaurant_sections c on c.restaurant_id=t.restaurant_id and c.id=t.section_id
   left join public.restaurant_table_sessions s on s.restaurant_id=t.restaurant_id and s.table_id=t.id and s.status='active'
   left join public.profiles p on p.id=s.waiter_id where t.restaurant_id=r and t.active and c.active),'[]'),
 'menu',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'category',c.name,'price',i.price_paise) order by c.display_order,i.display_order,i.id)
   from public.restaurant_menu_items i join public.restaurant_menu_categories c on c.restaurant_id=i.restaurant_id and c.id=i.category_id
   where i.restaurant_id=r and i.active and i.available and not i.archived and c.active and not c.archived),'[]'),
 'items',coalesce((select jsonb_agg(to_jsonb(i)-'restaurant_id'||jsonb_build_object('session',s.id) order by o.created_at,i.id)
   from public.restaurant_order_items i join public.restaurant_orders o on o.restaurant_id=i.restaurant_id and o.id=i.order_id
   join public.restaurant_table_sessions s on s.restaurant_id=o.restaurant_id and s.id=o.session_id
   where i.restaurant_id=r and o.status='submitted' and s.status='active'),'[]'));
end $$;

create table public.restaurant_floor_signals (
  restaurant_id uuid primary key references public.restaurants(id),
  changed_at timestamptz not null
);
alter table public.restaurant_floor_signals enable row level security;
revoke all on public.restaurant_floor_signals from public,anon,authenticated;
grant select on public.restaurant_floor_signals to authenticated;
create policy read_floor_signal on public.restaurant_floor_signals for select to authenticated using (
  exists (select from public.restaurant_members m where m.restaurant_id=restaurant_floor_signals.restaurant_id
    and m.user_id=(select auth.uid()) and m.is_active)
);
create function public.signal_floor_operation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.restaurant_floor_signals values(new.restaurant_id,clock_timestamp())
  on conflict (restaurant_id) do update set changed_at=excluded.changed_at;
  return new;
end $$;
revoke all on function public.signal_floor_operation() from public,anon,authenticated;
create trigger signal_floor_session after insert or update on public.restaurant_table_sessions
for each row execute function public.signal_floor_operation();
create trigger signal_floor_order after insert or update on public.restaurant_orders
for each row execute function public.signal_floor_operation();
create trigger signal_floor_item after insert or update on public.restaurant_order_items
for each row execute function public.signal_floor_operation();
alter publication supabase_realtime add table public.restaurant_floor_signals;

commit;
