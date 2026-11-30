begin;
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'server-one@example.invalid'),
  ('00000000-0000-4000-8000-000000000002', 'server-two@example.invalid');
insert into public.restaurants (id, name, restaurant_type)
values ('00000000-0000-4000-8000-000000000003', 'Test Kitchen', 'Cafe');
insert into public.restaurant_members (restaurant_id, user_id, role)
values ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'server');
insert into public.restaurant_sections (restaurant_id, id, name)
values ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000004', 'Dining');
insert into public.restaurant_tables (restaurant_id, section_id, id, name, seats)
values ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000004',
        '00000000-0000-4000-8000-000000000005', 'Table one', 4);
insert into public.restaurant_menu_categories (restaurant_id, id, name)
values ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000006', 'Meals');
insert into public.restaurant_menu_items (restaurant_id, category_id, id, name, price_paise)
values ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000006',
        '00000000-0000-4000-8000-000000000007', 'Test meal', 100);


insert into public.restaurant_members(restaurant_id,user_id,role) values ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002','owner');
do $$
declare r uuid:='00000000-0000-4000-8000-000000000003'; rev uuid; doc jsonb:='{"project":{"floors":[{"furniture":[{"id":"fixture","catalogId":"dining_table"}]}]},"sections":{},"tables":{"fixture":"00000000-0000-4000-8000-000000000005"}}';
begin
perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
rev:=public.write_floor_document(r,doc,null,false);
if jsonb_array_length(public.owner_pulse(r)->'tables')<>0 then raise exception 'Draft affected published count';end if;
perform public.write_floor_document(r,doc,rev,true);
if jsonb_array_length(public.owner_pulse(r)->'tables')<>1 then raise exception 'Published count wrong';end if;
if public.floor_workspace(r)#>>'{published,document,tables,fixture}' is distinct from '00000000-0000-4000-8000-000000000005' then raise exception 'Stable ID lost';end if;
end $$;
set local role authenticated;
do $$
declare r uuid:='00000000-0000-4000-8000-000000000003'; t uuid:='00000000-0000-4000-8000-000000000005';
m uuid:='00000000-0000-4000-8000-000000000007'; k uuid:=gen_random_uuid(); o uuid; i uuid; v uuid; payload jsonb;
begin
perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
payload:=jsonb_build_array(jsonb_build_object('id',m,'quantity',5));
o:=public.submit_service_order(r,t,k,2,payload);
if public.submit_service_order(r,t,k,2,payload) is distinct from o then raise exception 'Replay mismatch';end if;
select id into i from public.restaurant_order_items where order_id=o;
select session_id into v from public.restaurant_orders where id=o;
begin
perform public.close_service_session(r,v);
raise exception 'Premature close allowed';
exception when raise_exception then if sqlerrm not like 'Resolve all%' then raise;end if;
end;
perform public.change_service_quantity(r,i,gen_random_uuid(),'pending','preparing',4);
perform public.change_service_quantity(r,i,gen_random_uuid(),'preparing','ready',4);
perform public.change_service_quantity(r,i,gen_random_uuid(),'ready','served',4);
perform public.change_service_quantity(r,i,gen_random_uuid(),'pending','cancelled',1,'Fixture');
if (public.service_workspace(r)#>>'{items,0,served}')::int is distinct from 4 then raise exception 'Incorrect served count';end if;
perform public.close_service_session(r,v);
if public.service_workspace(r)#>'{tables,0,session}' is distinct from 'null'::jsonb then raise exception 'Table not released';end if;
end $$;
do $$
declare r uuid:='00000000-0000-4000-8000-000000000003'; draft uuid; visit uuid;
begin
if (public.historical_service(r)#>>'{sessions,0,orders,0,items,0,served}')::int is distinct from 4 then raise exception 'Historical item missing';end if;
reset role;
visit:=public.claim_restaurant_table(r,'00000000-0000-4000-8000-000000000005',gen_random_uuid(),'00000000-0000-4000-8000-000000000007',2,'');
select id into draft from public.restaurant_orders where restaurant_id=r and session_id=visit;
set local role authenticated;
if public.service_drafts(r)#>>'{0,id}' is distinct from draft::text then raise exception 'Draft missing';end if;
perform public.resolve_service_draft(r,draft,false);
if public.service_drafts(r) is distinct from '[]'::jsonb then raise exception 'Cancelled draft remains active';end if;
end $$;
rollback;
