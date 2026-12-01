do $$
declare r uuid; u uuid; t uuid; d uuid:=gen_random_uuid(); n uuid; request bigint;
begin
 select id into strict r from public.restaurants where name='Staging QA 3bedbdf514';
 select user_id into strict u from public.restaurant_members where restaurant_id=r and role='owner' and is_active limit 1;
 select id into strict t from public.restaurant_tables where restaurant_id=r limit 1;
 insert into public.service_push_devices values(d,r,u,'ExpoPushToken[fixture_'||gen_random_uuid()||']',now());
 insert into public.service_notifications(restaurant_id,recipient,category,title,message,table_id,event_key)
 values(r,u,'push-test','Test','Test',t,gen_random_uuid()::text) returning id into n;
 if (select count(*) from public.service_push_outbox where notification_id=n)<>1 then raise exception 'Expected one device job';end if;
 perform public.process_service_push();
 select request_id into strict request from public.service_push_outbox where notification_id=n and device_id=d;
 if request is null then raise exception 'Expo request missing';end if;
 insert into net._http_response(id,status_code,content) values(request,429,'{}');
 update public.service_push_outbox set next_at=now() where notification_id=n;
 perform public.process_service_push();
 if not exists(select from public.service_push_outbox where notification_id=n and phase='send' and attempts=1 and request_id is null and next_at>now())
 then raise exception 'Send rate limit did not schedule retry'; end if;
 update public.service_push_outbox set next_at=now() where notification_id=n;
 perform public.process_service_push();
 select request_id into strict request from public.service_push_outbox where notification_id=n and device_id=d;
 insert into net._http_response(id,status_code,content) values(request,200,'{"data":{"status":"ok","id":"fixture-ticket"}}');
 update public.service_push_outbox set next_at=now() where notification_id=n;
 perform public.process_service_push();
 if not exists(select from public.service_push_outbox where notification_id=n and ticket='fixture-ticket' and phase='receipt')
 then raise exception 'Ticket not persisted';end if;
 update public.service_push_outbox set next_at=now() where notification_id=n;
 perform public.process_service_push();
 select request_id into strict request from public.service_push_outbox where notification_id=n and device_id=d;
 insert into net._http_response(id,status_code,content) values(request,200,'{"data":{"fixture-ticket":{"status":"error","details":{"error":"DeviceNotRegistered"}}}}');
 update public.service_push_outbox set next_at=now() where notification_id=n;
 perform public.process_service_push();
 if exists(select from public.service_push_devices where device_id=d) then raise exception 'Invalid token still registered';end if;
 if not exists(select from public.service_push_outbox where notification_id=n and phase='failed' and outcome='DeviceNotRegistered')
 then raise exception 'Invalid receipt not recorded';end if;
end $$;
select 'PASS queue, rate-limit retry, ticket, receipt, invalid device cleanup' as result;
