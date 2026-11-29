begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('restaurant-images', 'restaurant-images', false, 5242880, array['image/jpeg','image/png','image/webp']);

create policy restoapp_image_read on storage.objects for select to authenticated
using (bucket_id = 'restaurant-images' and exists (
  select 1 from public.restaurant_members m where m.restaurant_id::text = split_part(name, '/', 1)
  and m.user_id = (select auth.uid()) and m.is_active
));

create policy restoapp_image_insert on storage.objects for insert to authenticated
with check (bucket_id = 'restaurant-images' and exists (
  select 1 from public.restaurant_members m where m.restaurant_id::text = split_part(name, '/', 1)
  and m.user_id = (select auth.uid()) and m.is_active and m.role = 'owner'
));

create policy restoapp_image_delete on storage.objects for delete to authenticated
using (bucket_id = 'restaurant-images' and exists (
  select 1 from public.restaurant_members m where m.restaurant_id::text = split_part(name, '/', 1)
  and m.user_id = (select auth.uid()) and m.is_active and m.role = 'owner'
));

commit;
