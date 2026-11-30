begin;

create table public.restaurant_table_sessions (
  restaurant_id uuid not null,
  id uuid not null default gen_random_uuid(),
  table_id uuid not null,
  waiter_id uuid,
  guests integer not null check (guests between 1 and 1000),
  status text not null default 'active' check (status in ('active','completed','cancelled')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  primary key (restaurant_id,id),
  foreign key (restaurant_id,table_id) references public.restaurant_tables(restaurant_id,id),
  foreign key (restaurant_id,waiter_id) references public.restaurant_members(restaurant_id,user_id),
  check ((status = 'active') = (ended_at is null)),
  check (ended_at is null or ended_at >= started_at)
);
create unique index restaurant_active_table_session
  on public.restaurant_table_sessions(restaurant_id,table_id) where status = 'active';

create table public.restaurant_orders (
  restaurant_id uuid not null,
  id uuid not null default gen_random_uuid(),
  session_id uuid not null,
  actor_id uuid not null,
  request_id uuid not null,
  status text not null check (status in ('draft','submitted','cancelled')),
  created_at timestamptz not null default now(),
  primary key (restaurant_id,id),
  unique (restaurant_id,actor_id,request_id),
  foreign key (restaurant_id,session_id) references public.restaurant_table_sessions(restaurant_id,id),
  foreign key (restaurant_id,actor_id) references public.restaurant_members(restaurant_id,user_id)
);
create index restaurant_orders_session on public.restaurant_orders(restaurant_id,session_id);
create unique index restaurant_initial_order_draft
  on public.restaurant_orders(restaurant_id,session_id) where status = 'draft';

create table public.restaurant_order_items (
  restaurant_id uuid not null,
  id uuid not null default gen_random_uuid(),
  order_id uuid not null,
  menu_item_id uuid not null,
  name text not null,
  price_paise integer not null check (price_paise >= 0),
  ordered integer not null check (ordered between 1 and 999),
  pending integer not null check (pending >= 0),
  preparing integer not null default 0 check (preparing >= 0),
  ready integer not null default 0 check (ready >= 0),
  served integer not null default 0 check (served >= 0),
  cancelled integer not null default 0 check (cancelled >= 0),
  version integer not null default 0 check (version >= 0),
  primary key (restaurant_id,id),
  foreign key (restaurant_id,order_id) references public.restaurant_orders(restaurant_id,id),
  foreign key (restaurant_id,menu_item_id) references public.restaurant_menu_items(restaurant_id,id),
  check (ordered = pending + preparing + ready + served + cancelled)
);
create index restaurant_order_items_order on public.restaurant_order_items(restaurant_id,order_id);

alter table public.restaurant_table_sessions enable row level security;
alter table public.restaurant_orders enable row level security;
alter table public.restaurant_order_items enable row level security;
revoke all on public.restaurant_table_sessions, public.restaurant_orders, public.restaurant_order_items from public, anon, authenticated;
grant select on public.restaurant_table_sessions, public.restaurant_orders, public.restaurant_order_items to authenticated;

create policy read_owned_sessions on public.restaurant_table_sessions for select to authenticated
using (exists (
  select 1 from public.restaurant_members m
  where m.restaurant_id = restaurant_table_sessions.restaurant_id and m.user_id = (select auth.uid())
  and m.is_active and (m.role = 'owner' or restaurant_table_sessions.waiter_id = m.user_id)
));
create policy read_visible_session_orders on public.restaurant_orders for select to authenticated
using (exists (
  select 1 from public.restaurant_table_sessions s
  where s.restaurant_id = restaurant_orders.restaurant_id and s.id = restaurant_orders.session_id
));
create policy read_visible_order_items on public.restaurant_order_items for select to authenticated
using (exists (
  select 1 from public.restaurant_orders o
  where o.restaurant_id = restaurant_order_items.restaurant_id and o.id = restaurant_order_items.order_id
));

commit;
