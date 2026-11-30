begin;
create function public.owner_pulse(p_restaurant uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare zone text; day_start timestamptz; day_end timestamptz; snapshot jsonb;
begin
 select r.timezone into zone from public.restaurants r join public.restaurant_members m on m.restaurant_id=r.id
 where r.id=p_restaurant and m.user_id=auth.uid() and m.role='owner' and m.is_active;
 if not found then raise exception 'Active owner membership required' using errcode='42501';end if;
 day_start:=date_trunc('day',now() at time zone zone) at time zone zone;
 day_end:=(date_trunc('day',now() at time zone zone)+interval '1 day') at time zone zone;
 snapshot:=public.service_workspace(p_restaurant);
 return jsonb_build_object(
  'tables',snapshot->'tables','items',snapshot->'items',
  'sections',(select count(*) from public.restaurant_sections where restaurant_id=p_restaurant and active),
  'employees',(select count(*) from public.restaurant_members where restaurant_id=p_restaurant and role='server' and is_active),
  'menu',jsonb_array_length(snapshot->'menu'),
  'staff',(select count(distinct waiter_id) from public.restaurant_table_sessions where restaurant_id=p_restaurant and status='active'),
  'today',(select jsonb_build_object('completed',count(*),'guests',coalesce(sum(guests),0),
    'averageMinutes',round(avg(extract(epoch from (ended_at-started_at))/60)))
    from public.restaurant_table_sessions where restaurant_id=p_restaurant and status='completed' and ended_at>=day_start and ended_at<day_end),
  'popular',(select coalesce(jsonb_agg(to_jsonb(d) order by quantity desc,name),'[]') from (
    select i.name,sum(i.ordered-i.cancelled) quantity from public.restaurant_order_items i
    join public.restaurant_orders o on o.restaurant_id=i.restaurant_id and o.id=i.order_id
    where o.restaurant_id=p_restaurant and o.status='submitted' and o.created_at>=day_start and o.created_at<day_end
    group by i.name having sum(i.ordered-i.cancelled)>0 order by quantity desc,i.name limit 5
  ) d),
  'hours',(select coalesce(jsonb_agg(to_jsonb(h) order by hour),'[]') from (
    select extract(hour from created_at at time zone zone)::int as "hour",count(*) as orders from public.restaurant_orders
    where restaurant_id=p_restaurant and status='submitted' and created_at>=day_start and created_at<day_end group by 1
  ) h));
end $$;
revoke all on function public.owner_pulse(uuid) from public,anon,authenticated;
grant execute on function public.owner_pulse(uuid) to authenticated;

create function public.ensure_restaurant_menu_token()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.published_menus(restaurant_id,token,menu)
 values(new.id,gen_random_uuid(),'{}') on conflict(restaurant_id) do nothing;
 return new;
end $$;
revoke all on function public.ensure_restaurant_menu_token() from public,anon,authenticated;
create trigger restaurant_menu_token_at_creation after insert on public.restaurants
 for each row execute function public.ensure_restaurant_menu_token();
commit;
