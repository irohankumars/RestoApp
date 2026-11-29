select
  (select count(*) = 4 and bool_and(relrowsecurity)
     from pg_class where oid in ('public.restaurants'::regclass, 'public.profiles'::regclass,
       'public.restaurant_members'::regclass, 'public.published_menus'::regclass)) as rls_enabled,
  not has_table_privilege('anon', 'public.published_menus', 'SELECT') as anonymous_cannot_list_menus,
  has_function_privilege('anon', 'public.read_restaurant_menu(uuid)', 'EXECUTE') as anonymous_can_read_by_token,
  not has_function_privilege('anon', 'public.publish_restaurant_menu(uuid,uuid,jsonb,jsonb)', 'EXECUTE') as anonymous_cannot_publish,
  has_function_privilege('authenticated', 'public.publish_restaurant_menu(uuid,uuid,jsonb,jsonb)', 'EXECUTE') as authenticated_can_call_publish,
  (select not public and file_size_limit = 5242880 from storage.buckets where id = 'restaurant-images') as private_image_bucket,
  (select count(*) = 3 from pg_policies where schemaname = 'storage' and tablename = 'objects'
     and policyname in ('restoapp_image_read','restoapp_image_insert','restoapp_image_delete')) as image_policies_present;
