begin;

-- The existing SELECT policy restricts drafts to active owners.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename = 'restaurant_floor_documents'
  ) then
    alter publication supabase_realtime add table public.restaurant_floor_documents;
  end if;
end $$;

commit;
