begin;
create function public.historical_service(r uuid, first_day date default null, last_day date default null, order_key uuid default null, visit_key uuid default null)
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
      select jsonb_agg(jsonb_build_object('id',o.id,'created',o.created_at,'items',coalesce((
        select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'price',i.price_paise,
          'ordered',i.ordered,'served',i.served,'cancelled',i.cancelled,'notes',i.notes) order by i.id)
        from public.restaurant_order_items i where i.restaurant_id=r and i.order_id=o.id),'[]')) order by o.created_at,o.id)
      from public.restaurant_orders o where o.restaurant_id=r and o.session_id=s.id and o.status='submitted'
      and (order_key is null or o.id=order_key)),'[]')) order by s.ended_at desc,s.id)
   from public.restaurant_table_sessions s join public.restaurant_tables t on t.restaurant_id=s.restaurant_id and t.id=s.table_id
   left join public.restaurant_members m on m.restaurant_id=s.restaurant_id and m.user_id=s.waiter_id
   left join public.profiles p on p.id=s.waiter_id
   where s.restaurant_id=r and s.status='completed' and (member_role='owner' or s.waiter_id=caller)
   and ((order_key is null and visit_key is null and s.ended_at>=low and s.ended_at<high)
    or (visit_key is not null and s.id=visit_key)
    or (order_key is not null and exists(select from public.restaurant_orders o where o.restaurant_id=r and o.session_id=s.id and o.id=order_key and o.status='submitted')))
 ),'[]'));
end $$;

create function public.resolve_service_draft(r uuid, draft uuid, submit boolean)
returns void language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); member_role public.restaurant_role; visit public.restaurant_table_sessions;
begin
 select role into member_role from public.restaurant_members where restaurant_id=r and user_id=caller and is_active for share;
 if not found then raise exception 'Active membership required' using errcode='42501';end if;
 select s.* into visit from public.restaurant_table_sessions s join public.restaurant_orders o on o.restaurant_id=s.restaurant_id and o.session_id=s.id
 where s.restaurant_id=r and o.id=draft and o.status='draft' and s.status='active' for update of s;
 if not found or (member_role<>'owner' and visit.waiter_id is distinct from caller) then raise exception 'Draft unavailable' using errcode='42501';end if;
 if submit then
   if not exists(select from public.restaurant_order_items where restaurant_id=r and order_id=draft)
     or exists(select from public.restaurant_order_items i join public.restaurant_menu_items m on m.restaurant_id=i.restaurant_id and m.id=i.menu_item_id
      join public.restaurant_menu_categories c on c.restaurant_id=m.restaurant_id and c.id=m.category_id
      where i.restaurant_id=r and i.order_id=draft and (not m.available or not m.active or m.archived or not c.active or c.archived))
     then raise exception 'Draft contains unavailable items';end if;
   update public.restaurant_orders set status='submitted' where restaurant_id=r and id=draft and status='draft';
 else
   update public.restaurant_orders set status='cancelled' where restaurant_id=r and id=draft and status='draft';
   if not exists(select from public.restaurant_orders where restaurant_id=r and session_id=visit.id and status in ('submitted','draft')) then
     update public.restaurant_table_sessions set status='cancelled',ended_at=clock_timestamp() where restaurant_id=r and id=visit.id;
   end if;
 end if;
 insert into public.service_draft_events values(r,draft,caller,submit,clock_timestamp());
end $$;
create table public.service_draft_events(
 restaurant_id uuid not null, order_id uuid not null, actor uuid not null, submitted boolean not null, occurred_at timestamptz not null,
 primary key(restaurant_id,order_id),
 foreign key(restaurant_id,order_id) references public.restaurant_orders(restaurant_id,id)
);
alter table public.service_draft_events enable row level security;
revoke all on public.service_draft_events from public,anon,authenticated;
create function public.service_drafts(r uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'table',t.name,'items',coalesce((
   select jsonb_agg(jsonb_build_object('name',i.name,'quantity',i.ordered)) from public.restaurant_order_items i
   where i.restaurant_id=r and i.order_id=o.id),'[]'))),'[]')
 from public.restaurant_orders o join public.restaurant_table_sessions s on s.restaurant_id=o.restaurant_id and s.id=o.session_id
 join public.restaurant_tables t on t.restaurant_id=s.restaurant_id and t.id=s.table_id
 where o.restaurant_id=r and o.status='draft' and s.status='active'
$$;
revoke all on function public.historical_service(uuid,date,date,uuid,uuid),public.resolve_service_draft(uuid,uuid,boolean),public.service_drafts(uuid) from public,anon,authenticated;
grant execute on function public.historical_service(uuid,date,date,uuid,uuid),public.resolve_service_draft(uuid,uuid,boolean),public.service_drafts(uuid) to authenticated;
revoke execute on function public.claim_restaurant_table(uuid,uuid,uuid,uuid,integer,text) from authenticated;
commit;
