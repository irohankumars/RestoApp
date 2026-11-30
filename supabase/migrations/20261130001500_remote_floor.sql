begin;
create function public.floor_workspace(r uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare member_role public.restaurant_role;
begin
 select role into member_role from public.restaurant_members where restaurant_id=r and user_id=auth.uid() and is_active;
 if not found then raise exception 'Active membership required' using errcode='42501';end if;
 return jsonb_build_object(
 'published',(select jsonb_build_object('id',id,'document',document) from public.restaurant_floor_documents where restaurant_id=r and status='published'),
 'draft',case when member_role='owner' then (select jsonb_build_object('id',id,'document',document) from public.restaurant_floor_documents where restaurant_id=r and status='draft') end,
 'sections',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'display_order',display_order,'is_active',active::int) order by display_order,id),'[]') from public.restaurant_sections where restaurant_id=r and (active or member_role='owner')),
 'tables',(select coalesce(jsonb_agg(to_jsonb(t)-'restaurant_id' order by name,id),'[]') from public.restaurant_tables t where restaurant_id=r and (active or member_role='owner')),
 'live',public.service_workspace(r));
end $$;

create function public.write_floor_document(r uuid, doc jsonb, expected uuid, publish boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare revision uuid; next_id uuid:=gen_random_uuid(); entry record; table_id uuid; section_id uuid; links jsonb;
begin
 perform 1 from public.restaurant_members where restaurant_id=r and user_id=auth.uid() and role='owner' and is_active for share;
 if not found then raise exception 'Active owner membership required' using errcode='42501';end if;
 perform 1 from public.restaurants where id=r for update;
 select id into revision from public.restaurant_floor_documents where restaurant_id=r and status='draft';
 if revision is distinct from expected then raise exception 'The draft changed. Reopen the editor.';end if;
 if pg_column_size(doc)>2000000 or jsonb_typeof(doc->'tables') is distinct from 'object'
 or jsonb_typeof(doc->'sections') is distinct from 'object'
 or jsonb_typeof(doc#>'{project,floors,0,furniture}') is distinct from 'array' then raise exception 'Invalid floor document';end if;
 links:=doc->'tables';
 if exists(select from jsonb_each_text(links) l where not exists(select from public.restaurant_tables t where t.restaurant_id=r and t.id=l.value::uuid and t.active))
 or exists(select from jsonb_each_text(doc->'sections') l where not exists(select from public.restaurant_sections s where s.restaurant_id=r and s.id=l.value::uuid and s.active))
 then raise exception 'A linked table or section is unavailable';end if;
 if exists(select from jsonb_object_keys(links || coalesce(doc->'newTables','{}')) k where not exists(
   select from jsonb_array_elements(doc#>'{project,floors,0,furniture}') f where f->>'id'=k
     and f->>'catalogId' ~ '^dining_table(_(round|square|oval|one|two|four|six|eight|group))?$'))
 then raise exception 'Only dining furniture can link to service';end if;
 if publish then
   perform 1 from public.restaurant_tables where restaurant_id=r order by id for update;
   for entry in select * from jsonb_each(coalesce(doc->'newTables','{}')) loop
     table_id:=replace(entry.value->>'id','table-','')::uuid;
     section_id:=(entry.value->>'sectionId')::uuid;
     if links ? entry.key or not exists(select from public.restaurant_sections where restaurant_id=r and id=section_id and active)
       then raise exception 'Invalid new table';end if;
     insert into public.restaurant_tables(restaurant_id,id,section_id,name,seats)
     values(r,table_id,section_id,entry.value->>'name',(entry.value->>'seats')::integer);
     links:=jsonb_set(links,array[entry.key],to_jsonb(table_id));
   end loop;
   if (select count(*) from jsonb_each_text(links)) <> (select count(distinct value) from jsonb_each_text(links))
     then raise exception 'Each operational table must be placed once';end if;
   if exists(select from public.restaurant_table_sessions s where s.restaurant_id=r and s.status='active'
     and not exists(select from jsonb_each_text(links) l where l.value=s.table_id::text))
     then raise exception 'Close active sessions before removing their tables';end if;
   doc:=jsonb_set(doc-'newTables','{tables}',links);
   update public.restaurant_floor_documents set status='archived' where restaurant_id=r and status in ('draft','published');
 else
   update public.restaurant_floor_documents set status='archived' where restaurant_id=r and status='draft';
 end if;
 insert into public.restaurant_floor_documents(restaurant_id,id,status,document)
 values(r,next_id,case when publish then 'published' else 'draft' end,doc);
 return next_id;
end $$;

create function public.is_published_service_table(r uuid,t uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select from public.restaurant_floor_documents d cross join lateral jsonb_each_text(d.document->'tables') l
 where d.restaurant_id=r and d.status='published' and l.value=t::text)
$$;
revoke all on function public.is_published_service_table(uuid,uuid) from public,anon,authenticated;
grant execute on function public.is_published_service_table(uuid,uuid) to authenticated;
alter function public.owner_pulse(uuid) rename to owner_pulse_catalog;
revoke all on function public.owner_pulse_catalog(uuid) from public,anon,authenticated;
create function public.owner_pulse(p_restaurant uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare pulse jsonb:=public.owner_pulse_catalog(p_restaurant);
begin
 return jsonb_set(pulse,'{tables}',(select coalesce(jsonb_agg(t),'[]') from jsonb_array_elements(pulse->'tables') t
 where public.is_published_service_table(p_restaurant,(t->>'id')::uuid)));
end $$;

revoke all on function public.floor_workspace(uuid),public.write_floor_document(uuid,jsonb,uuid,boolean),public.owner_pulse(uuid) from public,anon,authenticated;
grant execute on function public.floor_workspace(uuid),public.write_floor_document(uuid,jsonb,uuid,boolean),public.owner_pulse(uuid) to authenticated;
create function public.floor_section(r uuid, key uuid, label text, enabled boolean, direction integer default null) returns void
language plpgsql security definer set search_path='' as $$
declare neighbor uuid; position integer;
begin
 perform 1 from public.restaurant_members where restaurant_id=r and user_id=auth.uid() and role='owner' and is_active for share;
 if not found then raise exception 'Active owner membership required' using errcode='42501';end if;
 perform 1 from public.restaurants where id=r for update;
 if key is null then
   insert into public.restaurant_sections(restaurant_id,name,active,display_order)
   select r,btrim(label),enabled,coalesce(max(display_order)+1,0) from public.restaurant_sections where restaurant_id=r;
 elsif direction in (-1,1) then
   select display_order into position from public.restaurant_sections where restaurant_id=r and id=key;
   select id into neighbor from public.restaurant_sections where restaurant_id=r and (display_order-position)*direction>0 order by (display_order-position)*direction,id limit 1;
   update public.restaurant_sections s set display_order=case when s.id=neighbor then position else
      (select q.display_order from public.restaurant_sections q where q.restaurant_id=r and q.id=neighbor) end
   where s.restaurant_id=r and neighbor is not null and s.id in (key,neighbor);
 elsif label is null then
   delete from public.restaurant_sections s where s.restaurant_id=r and s.id=key
   and not exists(select from public.restaurant_floor_documents d cross join lateral jsonb_each_text(d.document->'sections') l
     where d.restaurant_id=r and d.status in ('draft','published') and l.value=key::text);
   if not found then raise exception 'Section is linked to a floor plan';end if;
 else
   if not enabled and exists(select from public.restaurant_tables t where t.restaurant_id=r and t.section_id=key
     and public.is_published_service_table(r,t.id)) then raise exception 'Remove published table links before disabling this section';end if;
   update public.restaurant_sections set name=btrim(label),active=enabled where restaurant_id=r and id=key;
 end if;
end $$;

create function public.floor_table(r uuid,key uuid,section uuid,label text,capacity integer,enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.restaurant_members where restaurant_id=r and user_id=auth.uid() and role='owner' and is_active for share;
 if not found then raise exception 'Active owner membership required' using errcode='42501';end if;
 perform 1 from public.restaurants where id=r for update;
 if key is not null then
   perform 1 from public.restaurant_tables where restaurant_id=r and id=key for update;
   if not found then raise exception 'Table unavailable';end if;
   if exists(select from public.restaurant_table_sessions where restaurant_id=r and table_id=key and status='active')
      then raise exception 'Close the active session before editing this table';end if;
 end if;
 if label is null then
   if public.is_published_service_table(r,key) then raise exception 'Remove the published table link first';end if;
   update public.restaurant_tables set active=false where restaurant_id=r and id=key;
 else
   if not exists(select from public.restaurant_sections where restaurant_id=r and id=section and active) then raise exception 'Select an active section';end if;
   if not enabled and public.is_published_service_table(r,key) then raise exception 'Remove the published table link first';end if;
   if key is null then
     insert into public.restaurant_tables(restaurant_id,section_id,name,seats,active) values(r,section,btrim(label),capacity,enabled);
   else
     update public.restaurant_tables set section_id=section,name=btrim(label),seats=capacity,active=enabled where restaurant_id=r and id=key;
   end if;
 end if;
end $$;
revoke all on function public.floor_section(uuid,uuid,text,boolean,integer),public.floor_table(uuid,uuid,uuid,text,integer,boolean) from public,anon,authenticated;
grant execute on function public.floor_section(uuid,uuid,text,boolean,integer),public.floor_table(uuid,uuid,uuid,text,integer,boolean) to authenticated;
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
  if role_name<>'owner' and visit.waiter_id is distinct from caller then raise exception 'Table already assigned' using errcode='42501';end if;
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

commit;
