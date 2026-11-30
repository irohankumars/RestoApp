begin;
create table public.global_menu_categories (
 id smallint primary key,
 name text not null unique
);
alter table public.global_menu_categories enable row level security;
revoke all on public.global_menu_categories from public, anon, authenticated;
grant select on public.global_menu_categories to authenticated;
create policy read_global_categories on public.global_menu_categories for select to authenticated using (true);
insert into public.global_menu_categories(id,name) values
(1, 'Breakfast & Tiffin'),
(2, 'Soups & Salads'),
(3, 'Starters'),
(4, 'North Indian'),
(5, 'South Indian'),
(6, 'Main Course'),
(7, 'Rice & Biryani'),
(8, 'Indian Breads'),
(9, 'Meals & Thalis'),
(10, 'Tandoori & Grills'),
(11, 'Chinese & Indo-Chinese'),
(12, 'Continental'),
(13, 'Arabian'),
(14, 'Fast Food'),
(15, 'Street Food & Chaat'),
(16, 'Snacks'),
(17, 'Combos & Platters'),
(18, 'Bakery'),
(19, 'Sweets & Desserts'),
(20, 'Beverages'),
(21, 'Sides & Add-ons'),
(22, 'Chef''s Specials');
alter table public.restaurant_menu_categories add column preset_id smallint references public.global_menu_categories(id);
create unique index restaurant_category_preset on public.restaurant_menu_categories(restaurant_id,preset_id);
alter table public.restaurant_menu_items drop constraint restaurant_menu_items_dietary_check;
alter table public.restaurant_menu_items add constraint restaurant_menu_items_dietary_check
 check (dietary in ('veg','non-veg','egg','vegan','jain'));

-- Match existing categories in place to preserve item references and custom ordering.
with matches as (
 select distinct on (c.restaurant_id,p.id) c.restaurant_id,c.id,p.id as preset
 from public.restaurant_menu_categories c join public.global_menu_categories p on lower(btrim(c.name))=lower(p.name)
 order by c.restaurant_id,p.id,c.archived,c.display_order,c.id
)
update public.restaurant_menu_categories c set preset_id=m.preset
from matches m where c.restaurant_id=m.restaurant_id and c.id=m.id;

insert into public.restaurant_menu_categories(restaurant_id,name,display_order,preset_id)
select r.id,p.name,coalesce((select max(c.display_order)+1 from public.restaurant_menu_categories c where c.restaurant_id=r.id),0)+p.id-1,p.id
from public.restaurants r cross join public.global_menu_categories p
where not exists(select from public.restaurant_menu_categories c where c.restaurant_id=r.id and c.preset_id=p.id);

create function public.seed_menu_categories() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.restaurant_menu_categories(restaurant_id,name,display_order,preset_id)
 select new.id,p.name,p.id-1,p.id from public.global_menu_categories p order by p.id;
 return new;
end $$;
revoke all on function public.seed_menu_categories() from public,anon,authenticated;
create trigger seed_menu_categories after insert on public.restaurants for each row execute function public.seed_menu_categories();

create function public.guard_menu_category_name() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.archived then return new; end if;
 if tg_op='UPDATE' and not old.archived and lower(btrim(old.name))=lower(btrim(new.name)) then return new; end if;
 perform 1 from public.restaurants where id=new.restaurant_id for update;
 if exists(select from public.restaurant_menu_categories c where c.restaurant_id=new.restaurant_id
   and c.id<>new.id and not c.archived and lower(btrim(c.name))=lower(btrim(new.name))) then
   raise exception 'A category with this name already exists' using errcode='23505';
 end if;
 return new;
end $$;
revoke all on function public.guard_menu_category_name() from public,anon,authenticated;
create trigger guard_menu_category_name before insert or update of name,archived on public.restaurant_menu_categories
 for each row execute function public.guard_menu_category_name();
create or replace function public.read_restaurant_menu(p_token uuid) returns jsonb
language sql stable security definer set search_path='' as $$
select jsonb_build_object('restaurant',jsonb_build_object('name',r.name,'image_path',case when r.logo is not null then r.id::text||'/'||r.logo end),
 'categories',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'description',c.description) order by c.display_order,c.id),'[]')
 from public.restaurant_menu_categories c where c.restaurant_id=r.id and c.active and not c.archived and exists (select from public.restaurant_menu_items i where i.restaurant_id=c.restaurant_id and i.category_id=c.id and i.active and not i.archived)),
 'foods',(select coalesce(jsonb_agg(jsonb_build_object('category_id',i.category_id,'name',i.name,'description',i.description,
 'price_paise',i.price_paise,'available',i.available,'dietary',i.dietary,'image_path',case when i.image_path is not null then r.id::text||'/'||i.image_path end) order by i.display_order,i.id),'[]')
 from public.restaurant_menu_items i join public.restaurant_menu_categories c on c.restaurant_id=i.restaurant_id and c.id=i.category_id
 where i.restaurant_id=r.id and i.active and not i.archived and c.active and not c.archived))
from public.published_menus p join public.restaurants r on r.id=p.restaurant_id where p.token=p_token
$$;

create or replace function public.manage_menu(p_restaurant uuid,p_action text,p_id uuid default null,p_values jsonb default '{}') returns jsonb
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
        from public.restaurant_menu_categories where restaurant_id=p_restaurant returning id into p_id;
        return to_jsonb(p_id);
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

commit;
