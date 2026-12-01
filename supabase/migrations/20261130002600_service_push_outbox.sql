begin;
create extension if not exists pg_net;

create table public.service_push_outbox (
 notification_id uuid not null references public.service_notifications(id),
 device_id uuid not null,
 phase text not null default 'send' check (phase in ('send','receipt','done','failed','uncertain','skipped')),
 attempts integer not null default 0,
 next_at timestamptz not null default now(),
 request_id bigint,
 requested_at timestamptz,
 ticket text,
 sent_token text,
 outcome text,
 primary key(notification_id,device_id)
);
alter table public.service_push_outbox enable row level security;
revoke all on public.service_push_outbox from public,anon,authenticated;
create index service_push_due on public.service_push_outbox(next_at) where phase in ('send','receipt');

create function public.enqueue_service_push() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.service_push_outbox(notification_id,device_id)
 select new.id,d.device_id from public.service_push_devices d
 where d.restaurant_id=new.restaurant_id and d.recipient=new.recipient
 on conflict do nothing;
 return new;
end $$;

create function public.process_service_push() returns void
language plpgsql security definer set search_path='' as $$
declare job record; response record; payload jsonb; result jsonb; code text; final_phase text;
 token text; new_request bigint; retry boolean;
begin
 if not pg_try_advisory_xact_lock(246975315) then return; end if;
 for job in
   select q.*,n.restaurant_id,n.recipient,n.category,n.read_at,n.created_at
   from public.service_push_outbox q join public.service_notifications n on n.id=q.notification_id
   where q.phase in ('send','receipt') and q.next_at<=now()
   order by q.next_at limit 40 for update of q skip locked
 loop
   if job.request_id is not null then
     select * into response from net._http_response where id=job.request_id;
     if not found and job.requested_at>now()-interval '5 minutes' then
       update public.service_push_outbox set next_at=now()+interval '1 minute'
       where notification_id=job.notification_id and device_id=job.device_id;
       continue;
     end if;
     payload:=null;
     begin payload:=response.content::jsonb;
     exception when invalid_text_representation then null;
     end;
     if job.phase='send' then
       result:=payload->'data';
       if result->>'status'='ok' and nullif(result->>'id','') is not null then
         update public.service_push_outbox set phase='receipt',ticket=result->>'id',attempts=0,
           request_id=null,next_at=now()+interval '15 minutes'
         where notification_id=job.notification_id and device_id=job.device_id;
         continue;
       end if;
     else
       result:=payload->'data'->job.ticket;
     end if;
     code:=result#>>'{details,error}';
     if code='DeviceNotRegistered' then
       delete from public.service_push_devices d where d.device_id=job.device_id and d.token=job.sent_token
         and d.recipient=job.recipient and d.restaurant_id=job.restaurant_id;
     end if;
     retry:=coalesce(response.status_code=429 or code='MessageRateExceeded'
       or (job.phase='receipt' and result is null and
         (response.status_code is null or response.status_code=200 or response.status_code>=500)),false);
     final_phase:=case
       when job.phase='receipt' and result->>'status'='ok' then 'done'
       when retry and job.attempts<6 then job.phase
       when job.phase='send' and (response.status_code is null or response.status_code>=500
         or (response.status_code=200 and result->>'status' is distinct from 'error')) then 'uncertain'
       else 'failed' end;
     update public.service_push_outbox set phase=final_phase,request_id=null,
       outcome=coalesce(code,case when final_phase='done' then 'provider_accepted' end,
         'http_'||response.status_code::text,'no_response'),
       next_at=now()+make_interval(mins=>least(60,1<<job.attempts))
     where notification_id=job.notification_id and device_id=job.device_id;
     continue;
   end if;

   if job.phase='receipt' then
     new_request:=net.http_post('https://exp.host/--/api/v2/push/getReceipts',
       body=>jsonb_build_object('ids',jsonb_build_array(job.ticket)),timeout_milliseconds=>10000);
   else
     select d.token into token from public.service_push_devices d
     join public.restaurant_members m on m.restaurant_id=d.restaurant_id and m.user_id=d.recipient
     where d.device_id=job.device_id and d.restaurant_id=job.restaurant_id and d.recipient=job.recipient and m.is_active
       and not exists(select from public.service_notification_preferences p
         where p.restaurant_id=d.restaurant_id and p.recipient=d.recipient and job.category=any(p.disabled_categories));
     if token is null or job.read_at is not null or job.created_at < now()-interval '1 hour' then
       update public.service_push_outbox set phase='skipped',outcome='no_longer_eligible'
       where notification_id=job.notification_id and device_id=job.device_id;
       continue;
     end if;
     new_request:=net.http_post('https://exp.host/--/api/v2/push/send',body=>jsonb_build_object(
       'to',token,'title','RestoApp','body','You have a new service notification.',
       'channelId','service','ttl',900,'data',jsonb_build_object('notificationId',job.notification_id)
     ),timeout_milliseconds=>10000);
   end if;
   update public.service_push_outbox set request_id=new_request,requested_at=now(),next_at=now()+interval '1 minute',
     attempts=attempts+1,sent_token=case when job.phase='send' then token else sent_token end
   where notification_id=job.notification_id and device_id=job.device_id;
 end loop;
end $$;
revoke all on function public.enqueue_service_push(),public.process_service_push() from public,anon,authenticated;
create trigger enqueue_service_push after insert on public.service_notifications
for each row execute function public.enqueue_service_push();
select cron.schedule('restoapp-service-push','* * * * *','select public.process_service_push()');
commit;
