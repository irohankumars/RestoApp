begin;

-- Additive operational storage. Client writes remain disabled until transactional APIs are reviewed.
create table public.restaurant_sections (
  restaurant_id uuid not null references public.restaurants(id),
  id uuid not null default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  active boolean not null default true,
  display_order integer not null default 0,
  primary key (restaurant_id, id)
);
create table public.restaurant_tables (
  restaurant_id uuid not null,
  id uuid not null default gen_random_uuid(),
  section_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 100),
  seats integer not null check (seats between 1 and 100),
  active boolean not null default true,
  primary key (restaurant_id, id),
  foreign key (restaurant_id, section_id) references public.restaurant_sections(restaurant_id, id)
);
create table public.restaurant_menu_categories (
  restaurant_id uuid not null references public.restaurants(id),
  id uuid not null default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  active boolean not null default true,
  display_order integer not null default 0,
  primary key (restaurant_id, id)
);
create table public.restaurant_menu_items (
  restaurant_id uuid not null,
  id uuid not null default gen_random_uuid(),
  category_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 100),
  description text not null default '' check (length(description) <= 500),
  price_paise integer not null check (price_paise between 0 and 999999999),
  image_path text,
  active boolean not null default true,
  available boolean not null default true,
  display_order integer not null default 0,
  primary key (restaurant_id, id),
  foreign key (restaurant_id, category_id) references public.restaurant_menu_categories(restaurant_id, id)
);
create table public.restaurant_floor_documents (
  restaurant_id uuid not null references public.restaurants(id),
  id uuid not null default gen_random_uuid(),
  status text not null check (status in ('draft', 'published', 'archived')),
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  created_at timestamptz not null default now(),
  primary key (restaurant_id, id)
);
create unique index restaurant_floor_current
  on public.restaurant_floor_documents (restaurant_id, status) where status in ('draft', 'published');

do $$
declare relation text;
begin
  foreach relation in array array['restaurant_sections','restaurant_tables','restaurant_menu_categories','restaurant_menu_items','restaurant_floor_documents']
  loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on public.%I from public, anon, authenticated', relation);
    execute format('grant select on public.%I to authenticated', relation);
    execute format(
      'create policy read_active_restaurant_member on public.%I for select to authenticated using
       (exists (select 1 from public.restaurant_members m where m.restaurant_id = %I.restaurant_id
        and m.user_id = (select auth.uid()) and m.is_active %s))',
      relation, relation, case when relation = 'restaurant_floor_documents'
        then 'and (restaurant_floor_documents.status = ''published'' or m.role = ''owner'')' else '' end
    );
  end loop;
end;
$$;

commit;
