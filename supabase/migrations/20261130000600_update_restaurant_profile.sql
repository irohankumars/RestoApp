begin;

create function public.update_restaurant_profile(
  p_restaurant uuid, p_name text, p_type text, p_phone text, p_address text, p_timezone text, p_logo text
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.restaurant_members m
  where m.user_id = (select auth.uid()) and m.restaurant_id = p_restaurant and m.role = 'owner' and m.is_active
  for share;
  if not found then raise exception 'Active owner membership required' using errcode = '42501'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'Enter a valid timezone' using errcode = '22023';
  end if;
  if p_logo is not null and p_logo !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$' then
    raise exception 'Invalid logo file name' using errcode = '22023';
  end if;
  update public.restaurants set name = btrim(p_name), restaurant_type = btrim(p_type),
    phone = nullif(btrim(p_phone), ''), address = nullif(btrim(p_address), ''),
    timezone = p_timezone, logo = p_logo, updated_at = now()
  where id = p_restaurant;
end;
$$;

revoke all on function public.update_restaurant_profile(uuid,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.update_restaurant_profile(uuid,text,text,text,text,text,text) to authenticated;

commit;
