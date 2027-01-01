-- Receipt photos: one private file for each transaction, named <person>/<transaction>.jpg.
-- The files are in Supabase Storage. These rules are checked there too, so they also hold for someone who goes around our function.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('receipts', 'receipts', false, 800000, array['image/jpeg']);

-- A token outlives "Sign out on all devices" by up to an hour, so the sign-in itself is looked up.
create function ledger.signed_in() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.sessions where id = (auth.jwt() ->> 'session_id')::uuid and user_id = auth.uid())
$$;
revoke execute on function ledger.signed_in() from public;
grant execute on function ledger.signed_in() to authenticated;

-- A person reaches only their own folder, and can only add a photo for a transaction of their own.
create policy "own receipts" on storage.objects for all to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text and (select ledger.signed_in()))
  with check (bucket_id = 'receipts' and (select ledger.signed_in()) and exists (
    select 1 from ledger.transactions t where t."ownerId" = (select auth.uid()) and t.id = split_part(split_part(objects.name, '/', 2), '.', 1) and objects.name = t."ownerId"::text || '/' || t.id || '.jpg'));
