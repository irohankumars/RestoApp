begin;

create type public.restaurant_role as enum ('owner', 'server');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 100),
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  restaurant_type text not null check (char_length(btrim(restaurant_type)) between 2 and 60),
  phone text check (char_length(phone) <= 30),
  address text check (char_length(address) <= 250),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.restaurant_members (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.restaurant_role not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (restaurant_id, user_id)
);

create index restaurant_members_user_idx on public.restaurant_members(user_id);
create unique index restaurant_members_one_owner_workspace
  on public.restaurant_members(user_id) where role = 'owner';

alter table public.profiles enable row level security;
alter table public.restaurants enable row level security;
alter table public.restaurant_members enable row level security;

revoke all on public.profiles, public.restaurants, public.restaurant_members
  from public, anon, authenticated;
grant select on public.profiles, public.restaurants, public.restaurant_members to authenticated;

create policy profiles_select_self on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy members_select_self on public.restaurant_members
  for select to authenticated using (user_id = (select auth.uid()));
create policy restaurants_select_active_member on public.restaurants
  for select to authenticated using (
    exists (
      select 1 from public.restaurant_members m
      where m.restaurant_id = restaurants.id and m.user_id = (select auth.uid()) and m.is_active
    )
  );

create function public.sync_auth_profile()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    update public.profiles set email = coalesce(new.email, ''), updated_at = now() where id = new.id;
  else
    insert into public.profiles(id, full_name, email)
    values (new.id, left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 100), coalesce(new.email, ''));
  end if;
  return new;
end;
$$;

revoke all on function public.sync_auth_profile() from public, anon, authenticated;
create trigger restoapp_auth_profile_insert after insert on auth.users
  for each row execute function public.sync_auth_profile();
create trigger restoapp_auth_profile_email after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function public.sync_auth_profile();

insert into public.profiles(id, full_name, email)
select id, left(btrim(coalesce(raw_user_meta_data ->> 'full_name', '')), 100), coalesce(email, '')
from auth.users
on conflict (id) do nothing;

create function public.create_restaurant(
  p_name text, p_restaurant_type text, p_phone text default null, p_address text default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  workspace_id uuid;
begin
  -- Lock the profile so concurrent requests by the same account serialize.
  perform 1 from public.profiles where id = caller_id for update;
  if not found then
    raise exception 'An authenticated profile is required' using errcode = '42501';
  end if;

  select restaurant_id into workspace_id
  from public.restaurant_members
  where user_id = caller_id and role = 'owner' and is_active;
  if found then
    return workspace_id;
  end if;

  if exists (select 1 from public.restaurant_members where user_id = caller_id) then
    raise exception 'This account already has a restaurant membership' using errcode = '42501';
  end if;

  insert into public.restaurants(name, restaurant_type, phone, address)
  values (btrim(p_name), btrim(p_restaurant_type), nullif(btrim(p_phone), ''), nullif(btrim(p_address), ''))
  returning id into workspace_id;

  insert into public.restaurant_members(restaurant_id, user_id, role)
  values (workspace_id, caller_id, 'owner');

  return workspace_id;
end;
$$;

revoke all on function public.create_restaurant(text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_restaurant(text, text, text, text) to authenticated;

commit;
