begin;
create table public.restaurant_offers (
 id uuid primary key, restaurant_id uuid not null references public.restaurants(id),
 data jsonb not null, status text not null check(status in ('draft','published','paused')),
 starts timestamptz not null, ends timestamptz check(ends>starts),
 days smallint[] not null check(cardinality(days)>0 and days <@ array[0,1,2,3,4,5,6]::smallint[]),
 daily_start time, daily_end time,
 position integer not null default 0 check(position>=0),
 version integer not null default 1, deleted boolean not null default false, unique(restaurant_id,id),
 check ((daily_start is null and daily_end is null) or
 (daily_start is not null and daily_end is not null and daily_start<>daily_end))
);
create index restaurant_offers_display on public.restaurant_offers(restaurant_id,position,id) where not deleted;
create table public.restaurant_offer_items (
 restaurant_id uuid not null, offer_id uuid, item_id uuid,
 foreign key(restaurant_id,offer_id) references public.restaurant_offers(restaurant_id,id),
 foreign key(restaurant_id,item_id) references public.restaurant_menu_items(restaurant_id,id),
 role text not null check(role in ('eligible','purchase','reward','component')),
 quantity integer not null check(quantity between 1 and 999),
 primary key(offer_id,item_id,role)
);
alter table public.restaurant_offers enable row level security;
alter table public.restaurant_offer_items enable row level security;
revoke all on public.restaurant_offers,public.restaurant_offer_items from public,anon,authenticated;

create function public.offer_state(o public.restaurant_offers, zone text, at_time timestamptz)
returns text language plpgsql stable set search_path='' as $$
declare local_time timestamp:=at_time at time zone zone; day_number int;
begin
 if o.status<>'published' then return o.status; end if;
 if o.ends<=at_time then return 'Expired'; end if;
 if o.starts>at_time then return 'Scheduled'; end if;
 day_number:=extract(dow from local_time);
 if o.daily_start>o.daily_end and local_time::time<o.daily_end then day_number:=(day_number+6)%7; end if;
 if not day_number=any(o.days) or (o.daily_start<o.daily_end and
 (local_time::time<o.daily_start or local_time::time>=o.daily_end)) or
 (o.daily_start>o.daily_end and local_time::time>=o.daily_end and local_time::time<o.daily_start)
 then return 'Outside availability hours'; end if;
 if not exists (
 select 1 from public.restaurant_menu_items i join public.restaurant_menu_categories c on c.id=i.category_id and c.restaurant_id=i.restaurant_id
 where i.restaurant_id=o.restaurant_id and i.active and i.available and not i.archived and c.active and not c.archived
 ) then return 'Temporarily unavailable'; end if;
 if exists (
 select 1 from public.restaurant_offer_items x
 left join public.restaurant_menu_items i on i.restaurant_id=x.restaurant_id and i.id=x.item_id and i.restaurant_id=o.restaurant_id and i.active and i.available and not i.archived
 left join public.restaurant_menu_categories c on c.id=i.category_id and c.restaurant_id=i.restaurant_id and c.active and not c.archived
 where x.offer_id=o.id group by x.role
 having count(c.id)=0 or (x.role='component' and count(c.id)<count(*))
 ) then return 'Temporarily unavailable'; end if;
 return 'Active';
end $$;

create function public.offer_list(r uuid, owner_view boolean) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(
 (case when owner_view then to_jsonb(o)-'restaurant_id'-'deleted' else '{}'::jsonb end)
 || jsonb_build_object('id',o.id,'data',o.data,'effective',s.state,'items',(
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'role',x.role,'quantity',x.quantity)),'[]')
 from public.restaurant_offer_items x join public.restaurant_menu_items i on i.restaurant_id=x.restaurant_id and i.id=x.item_id
 join public.restaurant_menu_categories c on c.id=i.category_id and c.restaurant_id=i.restaurant_id
 where x.offer_id=o.id and (owner_view or (i.active and i.available and not i.archived and c.active and not c.archived))
 )) order by o.position,o.id),'[]')
 from public.restaurant_offers o join public.restaurants a on a.id=o.restaurant_id
 cross join lateral (select public.offer_state(o,a.timezone,now()) state) s
 where o.restaurant_id=r and not o.deleted and (owner_view or s.state='Active')
$$;

create function public.manage_offers(r uuid, operation text, offer uuid default null, expected integer default null, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare member_role text; old_offer public.restaurant_offers; content jsonb; kind text; links jsonb; state text; sibling public.restaurant_offers; zone text;
begin
 select m.role into member_role from public.restaurant_members m where m.restaurant_id=r and m.user_id=auth.uid() and m.is_active for share;
 if member_role is null then raise exception 'Access denied' using errcode='42501'; end if;
 if operation='active' then return public.offer_list(r,false); end if;
 if member_role<>'owner' then raise exception 'Access denied' using errcode='42501'; end if;
 if operation='list' then return public.offer_list(r,true); end if;
 select a.timezone into zone from public.restaurants a where a.id=r for update;
 select * into old_offer from public.restaurant_offers o where o.id=offer and o.restaurant_id=r and not deleted;
 if operation='save' and expected is null and old_offer.id is not null then return to_jsonb(old_offer.version); end if;
 if (expected is not null and old_offer.version is distinct from expected)
 or (operation<>'save' and old_offer.id is null)
 then raise exception 'This offer has been updated. Please refresh and try again.' using errcode='40001'; end if;
 if operation='delete' then
  update public.restaurant_offers set deleted=true,version=version+1 where id=offer and restaurant_id=r;
 elsif operation='state' then
  state:=payload->>'status';
  if state is null or state not in ('published','paused') or old_offer.status='draft' then raise exception 'Please complete the required offer details.' using errcode='22023'; end if;
  update public.restaurant_offers set status=state,version=version+1 where id=offer and restaurant_id=r;
 elsif operation='duplicate' then
  insert into public.restaurant_offers(id,restaurant_id,data,status,starts,ends,days,daily_start,daily_end,position)
  values((payload->>'id')::uuid,r,old_offer.data||jsonb_build_object('title',left(old_offer.data->>'title',94)||' copy'),
    'draft',old_offer.starts,old_offer.ends,old_offer.days,old_offer.daily_start,old_offer.daily_end,
    (select max(position)+1 from public.restaurant_offers where restaurant_id=r))
  on conflict(id) do nothing;
  if found then
   insert into public.restaurant_offer_items select r,(payload->>'id')::uuid,item_id,role,quantity
    from public.restaurant_offer_items where offer_id=offer;
  end if;
 elsif operation='move' then
  if payload->>'direction'='-1' then
   select * into sibling from public.restaurant_offers where restaurant_id=r and not deleted and position<old_offer.position order by position desc limit 1;
  elsif payload->>'direction'='1' then
   select * into sibling from public.restaurant_offers where restaurant_id=r and not deleted and position>old_offer.position order by position limit 1;
  end if;
  if sibling.id is not null then
   update public.restaurant_offers set position=case when id=offer then sibling.position else old_offer.position end,
    version=version+1 where restaurant_id=r and id in (offer,sibling.id);
  end if;
 elsif operation='save' then
  content:=payload->'data'; kind:=content->>'type'; links:=coalesce(payload->'items','[]');
  if coalesce(length(trim(content->>'title')),0) not between 1 and 100
  or length(coalesce(content->>'description',''))>300 or length(coalesce(content->>'conditions',''))>2000
  or coalesce(content->>'theme','') not in ('green','ink','plum')
  or coalesce(kind,'') not in ('bogo','percentage','flat','complimentary','happy','combo','next','custom')
  or (content ? 'image' and coalesce(content->>'image','') !~ '^offers/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$')
  or (payload->>'status' is null or payload->>'status' not in ('draft','published','paused'))
  or (kind='percentage' and coalesce((content->>'percentage')::numeric,0) not between 0.01 and 100)
  or (kind in ('flat','combo') and coalesce((content->>'amount')::numeric,0) not between 0.01 and 99999999.99)
  or (content ? 'minimum' and coalesce((content->>'minimum')::numeric,0) not between 0.01 and 99999999.99)
  or (kind='happy' and (payload->>'daily_start' is null or payload->>'daily_end' is null))
  or (kind='bogo' and (not links @> '[{"role":"purchase"}]' or not links @> '[{"role":"reward"}]'))
  or (kind='complimentary' and not links @> '[{"role":"reward"}]')
  or (kind='combo' and (select count(*) from jsonb_array_elements(links) x where x->>'role'='component')<2)
  or jsonb_array_length(links)>200
  or exists(select 1 from jsonb_array_elements(links) x
    where coalesce(x->>'role','') not in ('eligible','purchase','reward','component')
      or (x->>'role'='eligible' and kind in ('bogo','complimentary','combo'))
      or (x->>'role'='purchase' and kind<>'bogo')
      or (x->>'role'='reward' and kind not in ('bogo','complimentary'))
      or (x->>'role'='component' and kind<>'combo'))
  then raise exception 'Please complete the required offer details.' using errcode='22023'; end if;
  if content ? 'image' and not exists (
   select 1 from storage.objects where bucket_id='restaurant-images' and name=r::text||'/'||(content->>'image')
  ) then raise exception 'Please complete the required offer details.' using errcode='22023'; end if;
  if exists(select 1 from jsonb_array_elements(links) x where not exists(
    select 1 from public.restaurant_menu_items i where i.id=(x->>'id')::uuid and i.restaurant_id=r and not i.archived
  )) then raise exception 'Please complete the required offer details.' using errcode='22023'; end if;
  insert into public.restaurant_offers(id,restaurant_id,data,status,starts,ends,days,daily_start,daily_end,position)
  values(offer,r,jsonb_strip_nulls(jsonb_build_object('title',trim(content->>'title'),'description',content->>'description',
   'conditions',content->>'conditions','type',kind,'theme',content->>'theme','image',content->>'image',
   'minimum',content->>'minimum','amount',content->>'amount','percentage',content->>'percentage')),
   payload->>'status',coalesce((payload->>'starts')::timestamp at time zone zone,now()),(payload->>'ends')::timestamp at time zone zone,
   array(select jsonb_array_elements_text(payload->'days')::smallint),(payload->>'daily_start')::time,(payload->>'daily_end')::time,
   coalesce(old_offer.position,(select max(position)+1 from public.restaurant_offers where restaurant_id=r),0))
  on conflict(id) do update set data=excluded.data,status=excluded.status,starts=excluded.starts,ends=excluded.ends,days=excluded.days,
   daily_start=excluded.daily_start,daily_end=excluded.daily_end,position=excluded.position,version=restaurant_offers.version+1
   where restaurant_offers.restaurant_id=r and restaurant_offers.version=expected and not restaurant_offers.deleted;
  if not found then raise exception 'This offer has been updated. Please refresh and try again.' using errcode='40001'; end if;
  delete from public.restaurant_offer_items where offer_id=offer;
  insert into public.restaurant_offer_items select r,offer,(x->>'id')::uuid,x->>'role',(x->>'quantity')::integer from jsonb_array_elements(links) x;
 else raise exception 'Access denied' using errcode='42501';
 end if;
 return public.offer_list(r,true);
end $$;

revoke all on function public.offer_state(public.restaurant_offers,text,timestamptz),public.offer_list(uuid,boolean),
 public.manage_offers(uuid,text,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.manage_offers(uuid,text,uuid,integer,jsonb) to authenticated;

create or replace function public.read_restaurant_menu(p_token uuid) returns jsonb
language sql stable security definer set search_path='' as $$
select jsonb_build_object('restaurant',jsonb_build_object('name',r.name,'image_path',case when r.logo is not null then r.id::text||'/'||r.logo end),
 'offers',(select coalesce(jsonb_agg((entry-'id'-'items'-'effective')||jsonb_build_object('image_path',case when entry->'data' ? 'image' then r.id::text||'/'||(entry->'data'->>'image') end,'data',(entry->'data')-'image','items', (select coalesce(jsonb_agg(link-'id'),'[]') from jsonb_array_elements(entry->'items') link)) order by ordinal),'[]') from jsonb_array_elements(public.offer_list(r.id,false)) with ordinality as entries(entry,ordinal)), 'categories',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'description',c.description) order by c.display_order,c.id),'[]')
 from public.restaurant_menu_categories c where c.restaurant_id=r.id and c.active and not c.archived and exists (select from public.restaurant_menu_items i where i.restaurant_id=c.restaurant_id and i.category_id=c.id and i.active and not i.archived)),
 'foods',(select coalesce(jsonb_agg(jsonb_build_object('category_id',i.category_id,'name',i.name,'description',i.description,
 'special_offer',i.available and exists(select 1 from public.restaurant_offers o where o.restaurant_id=r.id and not o.deleted and public.offer_state(o,r.timezone,now())='Active' and (not exists(select 1 from public.restaurant_offer_items x where x.offer_id=o.id) or exists(select 1 from public.restaurant_offer_items x where x.offer_id=o.id and x.item_id=i.id))), 'price_paise',i.price_paise,'available',i.available,'dietary',i.dietary,'image_path',case when i.image_path is not null then r.id::text||'/'||i.image_path end) order by i.display_order,i.id),'[]')
 from public.restaurant_menu_items i join public.restaurant_menu_categories c on c.restaurant_id=i.restaurant_id and c.id=i.category_id
 where i.restaurant_id=r.id and i.active and not i.archived and c.active and not c.archived))
from public.published_menus p join public.restaurants r on r.id=p.restaurant_id where p.token=p_token
$$;
revoke all on function public.read_restaurant_menu(uuid) from public,anon,authenticated;
grant execute on function public.read_restaurant_menu(uuid) to anon,authenticated;

create function public.is_active_offer_image(object_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.restaurant_offers o join public.restaurants r on r.id=o.restaurant_id
 join public.published_menus p on p.restaurant_id=r.id
 where not o.deleted and object_name=r.id::text||'/'||(o.data->>'image')
 and public.offer_state(o,r.timezone,now())='Active')
$$;
revoke all on function public.is_active_offer_image(text) from public,anon,authenticated;
grant execute on function public.is_active_offer_image(text) to anon;
create policy published_offer_image_read on storage.objects for select to anon
using (bucket_id='restaurant-images' and public.is_active_offer_image(name));
create policy restrict_offer_image_member_read on storage.objects as restrictive for select to authenticated
using (bucket_id<>'restaurant-images' or split_part(name,'/',2)<>'offers' or exists (
 select 1 from public.restaurant_members m where m.restaurant_id::text=split_part(name,'/',1)
 and m.user_id=(select auth.uid()) and m.is_active and m.role='owner'
));
create trigger notify_offer_changes after insert or update on public.restaurant_offers for each row execute function public.signal_floor_operation();
commit;
