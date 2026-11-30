-- Run against a disposable database with the foundation and operational migrations.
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

set local role authenticated;
do $$
declare
  restaurant constant uuid := '00000000-0000-4000-8000-000000000003';
  table_id constant uuid := '00000000-0000-4000-8000-000000000005';
  item constant uuid := '00000000-0000-4000-8000-000000000007';
  request constant uuid := '00000000-0000-4000-8000-000000000008';
  visit uuid;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
  begin
    perform public.claim_restaurant_table(restaurant, table_id, request, item, 2, '');
    raise exception 'Non-member was allowed to claim';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
  begin
    perform public.claim_restaurant_table(restaurant, table_id, request, item, 5, '');
    raise exception 'Over-capacity claim was accepted';
  exception when invalid_parameter_value then null;
  end;
  visit := public.claim_restaurant_table(restaurant, table_id, request, item, 2, '');
  if visit is null or visit is distinct from public.claim_restaurant_table(restaurant, table_id, request, item, 2, '') then
    raise exception 'Replay did not return the existing visit';
  end if;
  begin
    perform public.claim_restaurant_table(restaurant, table_id, gen_random_uuid(), item, 2, '');
    raise exception 'Duplicate table claim was accepted';
  exception when unique_violation then null;
  end;
  if (select count(*) from public.restaurant_order_items where pending = 1 and price_paise = 100) <> 1 then
    raise exception 'Expected one visible, server-priced first item';
  end if;

  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
  if exists (select 1 from public.restaurant_table_sessions) or exists (select 1 from public.restaurant_order_items) then
    raise exception 'Non-member can see order or visit data';
  end if;
end;
$$;
rollback;
