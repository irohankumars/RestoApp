begin;
alter table public.restaurant_menu_categories add column description text not null default '' check (length(description)<=500), add column archived boolean not null default false;
alter table public.restaurant_menu_items add column dietary text check (dietary in ('veg','non-veg')), add column archived boolean not null default false;

revoke execute on function public.publish_restaurant_menu(uuid,uuid,jsonb,jsonb) from authenticated;

create function public.menu_token(p_restaurant uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  if not exists (select 1 from public.restaurant_members where restaurant_id=p_restaurant and user_id=auth.uid() and role='owner' and is_active)
    then raise exception 'Active owner membership required' using errcode='42501'; end if;
  insert into public.published_menus(restaurant_id,token,menu)
  values(p_restaurant,gen_random_uuid(),'{}') on conflict(restaurant_id) do nothing;
  select token into result from public.published_menus where restaurant_id=p_restaurant;
  return result;
end $$;

create or replace function public.read_restaurant_menu(p_token uuid) returns jsonb
language sql stable security definer set search_path='' as $$
select jsonb_build_object('restaurant',jsonb_build_object('name',r.name,'image_path',case when r.logo is not null then r.id::text||'/'||r.logo end),
 'categories',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'description',c.description) order by c.display_order,c.id),'[]')
 from public.restaurant_menu_categories c where c.restaurant_id=r.id and c.active and not c.archived),
 'foods',(select coalesce(jsonb_agg(jsonb_build_object('category_id',i.category_id,'name',i.name,'description',i.description,
 'price_paise',i.price_paise,'available',i.available,'dietary',i.dietary,'image_path',case when i.image_path is not null then r.id::text||'/'||i.image_path end) order by i.display_order,i.id),'[]')
 from public.restaurant_menu_items i join public.restaurant_menu_categories c on c.restaurant_id=i.restaurant_id and c.id=i.category_id
 where i.restaurant_id=r.id and i.active and not i.archived and c.active and not c.archived))
from public.published_menus p join public.restaurants r on r.id=p.restaurant_id where p.token=p_token
$$;

create function public.manage_menu(p_restaurant uuid,p_action text,p_id uuid default null,p_values jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; sibling uuid; pos integer; group_id uuid; direction integer;
begin
  perform 1 from public.restaurant_members where restaurant_id=p_restaurant and user_id=auth.uid() and role='owner' and is_active for share;
  if not found then raise exception 'Active owner membership required' using errcode='42501'; end if;
  perform 1 from public.restaurants where id=p_restaurant for update;
  case p_action
    when 'list' then
      return jsonb_build_object('categories',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'description',description,
        'is_active',active::int,'display_order',display_order) order by display_order,id),'[]') from public.restaurant_menu_categories where restaurant_id=p_restaurant and not archived),
        'foods',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'description',i.description,'category_id',i.category_id,
        'price_paise',i.price_paise,'image',i.image_path,'dietary',i.dietary,'is_active',i.active::int,'category_active',c.active::int,
        'available',i.available::int,'display_order',i.display_order,'availability_at','','availability_by','') order by i.display_order,i.id),'[]')
        from public.restaurant_menu_items i join public.restaurant_menu_categories c on c.restaurant_id=i.restaurant_id and c.id=i.category_id
        where i.restaurant_id=p_restaurant and not i.archived and not c.archived));
    when 'category' then
      if p_id is null then
        insert into public.restaurant_menu_categories(restaurant_id,name,description,active,display_order)
        select p_restaurant,btrim(p_values->>'name'),p_values->>'description',(p_values->>'active')::boolean,coalesce(max(display_order)+1,0)
        from public.restaurant_menu_categories where restaurant_id=p_restaurant;
      else
        update public.restaurant_menu_categories set name=btrim(p_values->>'name'),description=p_values->>'description',active=(p_values->>'active')::boolean
        where restaurant_id=p_restaurant and id=p_id and not archived;
      end if;
    when 'food' then
      group_id := (p_values->>'categoryId')::uuid;
      if p_values->>'dietary' is null then raise exception 'Choose a dietary classification'; end if;
      if (p_values->>'image') is not null and (p_values->>'image') !~ '^[0-9a-f-]{36}[.]jpg$' then raise exception 'Invalid image reference'; end if;
      perform 1 from public.restaurant_menu_categories where restaurant_id=p_restaurant and id=group_id and not archived;
      if not found then raise exception 'Category unavailable' using errcode='22023'; end if;
      select coalesce(max(display_order)+1,0) into pos from public.restaurant_menu_items where restaurant_id=p_restaurant and category_id=group_id;
      if p_id is null then
        insert into public.restaurant_menu_items(restaurant_id,category_id,name,description,price_paise,active,dietary,image_path,display_order)
        values(p_restaurant,group_id,btrim(p_values->>'name'),p_values->>'description',(p_values->>'pricePaise')::int,(p_values->>'active')::boolean,p_values->>'dietary',p_values->>'image',pos);
      else
        update public.restaurant_menu_items set category_id=group_id,name=btrim(p_values->>'name'),description=p_values->>'description',
          price_paise=(p_values->>'pricePaise')::int,active=(p_values->>'active')::boolean,dietary=p_values->>'dietary',image_path=p_values->>'image',
          display_order=case when category_id=group_id then display_order else pos end
        where restaurant_id=p_restaurant and id=p_id and not archived;
      end if;
    when 'remove-food' then
      update public.restaurant_menu_items set archived=true,active=false where restaurant_id=p_restaurant and id=p_id and not archived;
    when 'remove-category' then
      if exists(select 1 from public.restaurant_menu_items where restaurant_id=p_restaurant and category_id=p_id and not archived)
        then raise exception 'Remove or move the category items first'; end if;
      update public.restaurant_menu_categories set archived=true,active=false where restaurant_id=p_restaurant and id=p_id and not archived;
    when 'availability' then
      update public.restaurant_menu_items i set available=(p_values->>'available')::boolean
      from public.restaurant_menu_categories c where i.restaurant_id=p_restaurant and i.id=p_id and i.active and not i.archived
        and c.restaurant_id=i.restaurant_id and c.id=i.category_id and c.active and not c.archived;
      if not found then raise exception 'Reactivate the item and category first'; end if;
    when 'move-category','move-food' then
      direction := (p_values->>'direction')::int;
      if direction is null or direction not in (-1,1) then raise exception 'Invalid direction'; end if;
      if p_action='move-category' then
        select display_order into pos from public.restaurant_menu_categories where restaurant_id=p_restaurant and id=p_id and not archived;
        select id into sibling from public.restaurant_menu_categories where restaurant_id=p_restaurant and not archived and (display_order-pos)*direction>0
          order by (display_order-pos)*direction,id limit 1;
        update public.restaurant_menu_categories c set display_order=case when c.id=sibling then pos else
          (select s.display_order from public.restaurant_menu_categories s where s.restaurant_id=p_restaurant and s.id=sibling) end
        where sibling is not null and c.restaurant_id=p_restaurant and c.id in (p_id,sibling);
      else
        select category_id,display_order into group_id,pos from public.restaurant_menu_items where restaurant_id=p_restaurant and id=p_id and not archived;
        select id into sibling from public.restaurant_menu_items where restaurant_id=p_restaurant and category_id=group_id and not archived and (display_order-pos)*direction>0
          order by (display_order-pos)*direction,id limit 1;
        update public.restaurant_menu_items i set display_order=case when i.id=sibling then pos else
          (select s.display_order from public.restaurant_menu_items s where s.restaurant_id=p_restaurant and s.id=sibling) end
        where sibling is not null and i.restaurant_id=p_restaurant and i.id in (p_id,sibling);
      end if;
    else raise exception 'Unknown menu operation' using errcode='22023';
  end case;
  return null;
end $$;

revoke all on function public.menu_token(uuid),public.manage_menu(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.menu_token(uuid),public.manage_menu(uuid,text,uuid,jsonb) to authenticated;
commit;
