begin;

alter table public.restaurant_table_sessions
  add column notes text not null default '' check (length(notes) <= 500);

create function public.claim_restaurant_table(
  p_restaurant uuid, p_table uuid, p_request uuid, p_menu_item uuid, p_guests integer, p_notes text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  seats integer;
  item_name text;
  item_price integer;
  visit_id uuid;
  initial_order_id uuid;
  previous_table uuid;
  previous_status text;
begin
  perform 1 from public.restaurant_members m
  where m.restaurant_id = p_restaurant and m.user_id = actor
    and m.is_active and m.role = 'server'
  for share;
  if not found then
    raise exception 'Active server membership required' using errcode = '42501';
  end if;
  if p_request is null or p_guests is null or p_guests < 1 or length(coalesce(p_notes, '')) > 500 then
    raise exception 'Invalid claim details' using errcode = '22023';
  end if;

  -- Serialize request replay even if the caller retries against a different table.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    p_restaurant::text || ':' || actor::text || ':' || p_request::text, 0));
  select s.id, s.table_id, s.status into visit_id, previous_table, previous_status
  from public.restaurant_orders o
  join public.restaurant_table_sessions s on s.restaurant_id = o.restaurant_id and s.id = o.session_id
  where o.restaurant_id = p_restaurant and o.actor_id = actor and o.request_id = p_request;

  if found then
    if previous_table is distinct from p_table or previous_status <> 'active' then
      raise exception 'Claim request already used' using errcode = '22023';
    end if;
    return visit_id;
  end if;

  select t.seats into seats
  from public.restaurant_tables t
  join public.restaurant_sections s on s.restaurant_id = t.restaurant_id and s.id = t.section_id
  where t.restaurant_id = p_restaurant and t.id = p_table and t.active and s.active
  for update of t for share of s;
  if not found or p_guests > seats then
    raise exception 'Table unavailable or party exceeds capacity' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.restaurant_table_sessions s
    where s.restaurant_id = p_restaurant and s.table_id = p_table and s.status = 'active'
  ) then
    raise exception 'Table already has an active visit' using errcode = '23505';
  end if;

  select i.name, i.price_paise into item_name, item_price
  from public.restaurant_menu_items i
  join public.restaurant_menu_categories c on c.restaurant_id = i.restaurant_id and c.id = i.category_id
  where i.restaurant_id = p_restaurant and i.id = p_menu_item and i.active and i.available and c.active
  for share of i, c;
  if not found then
    raise exception 'Menu item unavailable' using errcode = '22023';
  end if;

  insert into public.restaurant_table_sessions (restaurant_id, table_id, waiter_id, guests, notes)
  values (p_restaurant, p_table, actor, p_guests, coalesce(p_notes, ''))
  returning id into visit_id;
  insert into public.restaurant_orders (restaurant_id, session_id, actor_id, request_id, status)
  values (p_restaurant, visit_id, actor, p_request, 'draft')
  returning id into initial_order_id;
  insert into public.restaurant_order_items
    (restaurant_id, order_id, menu_item_id, name, price_paise, ordered, pending)
  values (p_restaurant, initial_order_id, p_menu_item, item_name, item_price, 1, 1);
  return visit_id;
end;
$$;

revoke all on function public.claim_restaurant_table(uuid, uuid, uuid, uuid, integer, text)
  from public, anon, authenticated;
grant execute on function public.claim_restaurant_table(uuid, uuid, uuid, uuid, integer, text)
  to authenticated;

commit;
