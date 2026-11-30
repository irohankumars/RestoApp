begin;
create function public.is_published_menu_image(p_name text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.published_menus p join public.restaurants r on r.id=p.restaurant_id
    where r.id::text=split_part(p_name,'/',1)
      and (
        p_name=r.id::text||'/'||r.logo
        or exists (
          select 1 from public.restaurant_menu_items i
          join public.restaurant_menu_categories c on c.restaurant_id=i.restaurant_id and c.id=i.category_id
          where i.restaurant_id=r.id and i.active and not i.archived and c.active and not c.archived
            and p_name=r.id::text||'/'||i.image_path
        )
      )
  )
$$;
revoke all on function public.is_published_menu_image(text) from public, anon, authenticated;
grant execute on function public.is_published_menu_image(text) to anon;
create policy published_menu_image_read on storage.objects for select to anon
using (bucket_id='restaurant-images' and public.is_published_menu_image(name));
commit;
