begin;
insert into auth.users(id,email) values ('2ebb31b2-8e17-47fc-873a-cec1222573f9','pulse-owner@example.invalid');
set local role authenticated;
do $$
declare r uuid; again uuid; pulse jsonb; t uuid;
begin
perform set_config('request.jwt.claim.sub','2ebb31b2-8e17-47fc-873a-cec1222573f9',true);
if public.read_current_workspace()->'hasMembership' is distinct from 'false'::jsonb then raise exception 'New owner already has membership';end if;
r:=public.create_restaurant('Pulse fixture','Cafe');
again:=public.create_restaurant('Duplicate fixture','Cafe');
if r is distinct from again then raise exception 'Restaurant duplicated';end if;
pulse:=public.owner_pulse(r);
if pulse->'tables' is distinct from '[]'::jsonb or pulse#>>'{today,completed}' is distinct from '0' then raise exception 'Incorrect empty snapshot';end if;
perform set_config('resto.audit_restaurant',r::text,true);
perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
begin
perform public.owner_pulse(r);
raise exception 'Cross-tenant read allowed';
exception when insufficient_privilege then null;
end;
end $$;
reset role;
do $$ begin
 if not exists(select from public.published_menus where restaurant_id=current_setting('resto.audit_restaurant')::uuid) then raise exception 'Token missing';end if;
end $$;
rollback;
