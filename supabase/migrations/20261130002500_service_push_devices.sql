begin;
create table public.service_push_devices (
 device_id uuid primary key,
 restaurant_id uuid not null,
 recipient uuid not null,
 token text not null unique check (length(token) between 20 and 200),
 updated_at timestamptz not null default now(),
 foreign key (restaurant_id,recipient) references public.restaurant_members(restaurant_id,user_id)
);
alter table public.service_push_devices enable row level security;
revoke all on public.service_push_devices from public,anon,authenticated;
grant select,insert,update,delete on public.service_push_devices to service_role;

create function public.set_service_push_device(r uuid, device uuid, expo_token text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if expo_token is null then
   delete from public.service_push_devices where device_id=device and recipient=auth.uid() and restaurant_id=r;
   return;
 end if;
 if expo_token !~ '^(Expo|Exponent)PushToken\[[a-zA-Z0-9_-]+\]$'
   or not exists(select from public.restaurant_members m where m.restaurant_id=r and m.user_id=auth.uid() and m.is_active)
 then raise exception 'Invalid push registration' using errcode='42501';end if;
 insert into public.service_push_devices(device_id,restaurant_id,recipient,token)
 values(device,r,auth.uid(),expo_token)
 on conflict(device_id) do update set token=excluded.token,updated_at=now()
 where service_push_devices.recipient=auth.uid() and service_push_devices.restaurant_id=r;
 if not found then raise exception 'Device registration unavailable' using errcode='42501';end if;
end $$;
revoke all on function public.set_service_push_device(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.set_service_push_device(uuid,uuid,text) to authenticated;
commit;
