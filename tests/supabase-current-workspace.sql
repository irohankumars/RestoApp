-- Run against a disposable database with the foundation and workspace migrations.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000001001', 'owner@example.invalid', '{"full_name":"Owner"}'),
  ('00000000-0000-4000-8000-000000001002', 'server@example.invalid', '{"full_name":"Server"}'),
  ('00000000-0000-4000-8000-000000001003', 'inactive@example.invalid', '{"full_name":"Inactive"}');
insert into public.restaurants (id, name, restaurant_type, timezone) values
  ('00000000-0000-4000-8000-000000001004', 'Owner Cafe', 'Cafe', 'Europe/London'),
  ('00000000-0000-4000-8000-000000001005', 'Server Cafe', 'Cafe', 'Asia/Kolkata');
insert into public.restaurant_members (restaurant_id, user_id, role, is_active) values
  ('00000000-0000-4000-8000-000000001004', '00000000-0000-4000-8000-000000001001', 'owner', true),
  ('00000000-0000-4000-8000-000000001005', '00000000-0000-4000-8000-000000001002', 'server', true),
  ('00000000-0000-4000-8000-000000001005', '00000000-0000-4000-8000-000000001003', 'server', false);

set local role anon;
do $$
begin
  begin
    perform public.read_current_workspace();
    raise exception 'Anonymous workspace access was permitted';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role authenticated;
do $$
declare
  workspace jsonb;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000001001', true);
  workspace := public.read_current_workspace();
  if workspace #>> '{membership,role}' is distinct from 'owner'
    or workspace #>> '{membership,restaurant,timezone}' is distinct from 'Europe/London' then
    raise exception 'Owner workspace did not resolve';
  end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000001002', true);
  workspace := public.read_current_workspace();
  if workspace #>> '{membership,role}' is distinct from 'server'
    or workspace #>> '{membership,restaurant,name}' is distinct from 'Server Cafe'
    or workspace #>> '{profile,email}' is distinct from 'server@example.invalid' then
    raise exception 'Server workspace did not resolve within its tenant';
  end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000001003', true);
  workspace := public.read_current_workspace();
  if workspace -> 'membership' is distinct from 'null'::jsonb
    or workspace -> 'hasMembership' is distinct from 'true'::jsonb then
    raise exception 'Inactive account must retain membership history without workspace access';
  end if;
end;
$$;
rollback;
