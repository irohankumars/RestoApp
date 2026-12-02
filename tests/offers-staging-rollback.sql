begin;
do $$
declare
 r uuid:=gen_random_uuid(); owner_id uuid:=gen_random_uuid(); waiter_id uuid:=gen_random_uuid();
 token uuid:=gen_random_uuid(); category uuid:=gen_random_uuid(); dish uuid:=gen_random_uuid(); offer uuid:=gen_random_uuid();
 other uuid:=gen_random_uuid(); result jsonb; payload jsonb;
begin
 insert into auth.users(id,email,raw_user_meta_data) values
  (owner_id,owner_id::text||'@example.invalid','{"full_name":"Offer fixture owner"}'),
  (waiter_id,waiter_id::text||'@example.invalid','{"full_name":"Offer fixture waiter"}');
 insert into public.restaurants(id,name,restaurant_type) values (r,'Offers rollback fixture','Cafe'),(other,'Other fixture','Cafe');
 insert into public.restaurant_members(restaurant_id,user_id,role) values (r,owner_id,'owner'),(r,waiter_id,'server');
 select p.token into strict token from public.published_menus p where p.restaurant_id=r;
 insert into public.restaurant_menu_categories(restaurant_id,id,name) values (r,category,'Offer fixture category');
 insert into public.restaurant_menu_items(restaurant_id,id,category_id,name,price_paise,dietary) values (r,dish,category,'Coffee',15000,'veg');
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 payload:=jsonb_build_object('data',jsonb_build_object('title','Offer fixture','type','bogo','theme','green'),
   'status','draft','days',jsonb_build_array(0,1,2,3,4,5,6),'items',jsonb_build_array(
     jsonb_build_object('id',dish,'role','purchase','quantity',1),
     jsonb_build_object('id',dish,'role','reward','quantity',1)));
 perform public.manage_offers(r,'save',offer,null,payload);
 if jsonb_array_length(public.read_restaurant_menu(token)->'offers')<>0 then raise exception 'Draft leaked'; end if;
 perform public.manage_offers(r,'save',offer,1,payload||'{"status":"published"}');
 result:=public.read_restaurant_menu(token);
 if result#>>'{offers,0,data,title}' is distinct from 'Offer fixture'
   or result#>>'{foods,0,special_offer}' is distinct from 'true'
   or (result->'offers'->0) ? 'id' then raise exception 'Unexpected public offer projection'; end if;
 perform set_config('request.jwt.claim.sub',waiter_id::text,true);
 if jsonb_array_length(public.manage_offers(r,'active'))<>1 then raise exception 'Waiter cannot see offer'; end if;
 begin
   perform public.manage_offers(r,'state',offer,2,'{"status":"paused"}');
   raise exception 'Waiter write succeeded';
 exception when insufficient_privilege then null;
 end;
 begin
   perform public.manage_offers(other,'active');
   raise exception 'Cross-tenant access succeeded';
 exception when insufficient_privilege then null;
 end;
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 perform public.manage_offers(r,'state',offer,2,'{"status":"paused"}');
 if jsonb_array_length(public.read_restaurant_menu(token)->'offers')<>0 then raise exception 'Paused offer leaked'; end if;
end $$;
rollback;
select 'Offer staging rollback checks passed' as result;
