begin;
create function public.set_restaurant_employee_active(p_restaurant uuid,p_employee uuid,p_active boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.restaurant_members
  where restaurant_id=p_restaurant and user_id=auth.uid() and role='owner' and is_active for share;
  if not found then raise exception 'Active owner membership required' using errcode='42501'; end if;
  if p_employee=auth.uid() or p_active is null then
    raise exception 'Invalid employee activation request' using errcode='22023';
  end if;
  perform 1 from public.restaurant_members
  where restaurant_id=p_restaurant and user_id=p_employee for update;
  if not found then raise exception 'Employee not found in this restaurant' using errcode='22023'; end if;
  if not p_active and exists (
    select 1 from public.restaurant_table_sessions
    where restaurant_id=p_restaurant and waiter_id=p_employee and status='active'
  ) then raise exception 'Transfer this waiter’s active visits first' using errcode='22023'; end if;
  update public.restaurant_members set is_active=p_active
  where restaurant_id=p_restaurant and user_id=p_employee and is_active is distinct from p_active;
end $$;
revoke all on function public.set_restaurant_employee_active(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_restaurant_employee_active(uuid,uuid,boolean) to authenticated;
commit;
