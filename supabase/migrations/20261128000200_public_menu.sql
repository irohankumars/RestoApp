begin;

create table public.published_menus (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  token uuid not null unique,
  menu jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.published_menus enable row level security;
revoke all on public.published_menus from public, anon, authenticated;

create function public.publish_restaurant_menu(p_restaurant uuid, p_token uuid, p_categories jsonb, p_foods jsonb)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  label text;
  changed_at timestamptz;
begin
  select r.name into label from public.restaurants r
  join public.restaurant_members m on m.restaurant_id = r.id
  where r.id = p_restaurant and m.user_id = auth.uid() and m.role = 'owner' and m.is_active;
  if not found then raise exception 'Active restaurant owner required' using errcode = '42501'; end if;
  if p_token is null or jsonb_typeof(p_categories) is distinct from 'array'
    or jsonb_typeof(p_foods) is distinct from 'array'
    or pg_column_size(p_categories) + pg_column_size(p_foods) > 524288 then
    raise exception 'Invalid menu payload' using errcode = '22023';
  end if;
  insert into public.published_menus as existing (restaurant_id, token, menu)
  values (p_restaurant, p_token, jsonb_build_object(
    'restaurant', jsonb_build_object('name', label),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name)), '[]'::jsonb)
      from jsonb_to_recordset(p_categories) as c(id uuid, name varchar(100))),
    'foods', (select coalesce(jsonb_agg(jsonb_build_object(
      'category_id', f.category_id, 'name', f.name, 'description', f.description,
      'price_paise', f.price_paise, 'available', f.available)), '[]'::jsonb)
      from jsonb_to_recordset(p_foods) as f(category_id uuid, name varchar(100), description varchar(500), price_paise integer, available boolean)
      where f.price_paise >= 0)
  ))
  on conflict (restaurant_id) do update set menu = excluded.menu, updated_at = now()
  where existing.token = excluded.token
  returning updated_at into changed_at;
  if not found then raise exception 'The existing menu token cannot be changed' using errcode = '22023'; end if;
  return changed_at;
end;
$$;
revoke all on function public.publish_restaurant_menu(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.publish_restaurant_menu(uuid, uuid, jsonb, jsonb) to authenticated;

create function public.read_restaurant_menu(p_token uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select menu from public.published_menus where token = p_token
$$;
revoke all on function public.read_restaurant_menu(uuid) from public, anon, authenticated;
grant execute on function public.read_restaurant_menu(uuid) to anon, authenticated;

commit;
