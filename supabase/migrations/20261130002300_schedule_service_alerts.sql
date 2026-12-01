begin;
create extension if not exists pg_cron;
select cron.schedule('restoapp-service-alerts','* * * * *','select public.scan_service_alerts()');
commit;
