-- Sealed letters: once a letter is sent, what the recipient sees cannot change.
-- To edit it, the sender first takes it back (revokes it), which stops the shared link.
-- Also: a page may only point at image files stored under its own letter's folder.
-- Edge Functions use the service role, which bypasses these policies.

-- ---------------------------------------------------------------------------
-- Is this one of my letters, and is it currently sealed?
-- Takes text so storage folder names can be passed in without a cast error.
-- ---------------------------------------------------------------------------
create or replace function public.is_letter_sealed(p_letter_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.letters l
    where l.id::text = p_letter_id
      and l.sender_id = auth.uid()
      and l.status in ('sent', 'opened', 'read')
  );
$$;

revoke execute on function public.is_letter_sealed(text) from public, anon;
grant execute on function public.is_letter_sealed(text) to authenticated;

-- Image paths are always "<sender id>/<letter id>/<page id>/<file>".
create or replace function public.is_own_letter_image_path(p_path text, p_letter_id uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select split_part(p_path, '/', 1) = auth.uid()::text
     and split_part(p_path, '/', 2) = p_letter_id::text
     and p_path !~ '(^|/)\.\.?(/|$)';
$$;

-- ---------------------------------------------------------------------------
-- letters: no sender edits while sealed (status changes go through Edge Functions)
-- ---------------------------------------------------------------------------
drop policy if exists "letters_update_own" on public.letters;
create policy "letters_update_own"
  on public.letters for update
  to authenticated
  using (sender_id = auth.uid() and status in ('draft', 'revoked'))
  with check (sender_id = auth.uid() and status in ('draft', 'revoked'));

-- ---------------------------------------------------------------------------
-- letter_pages
-- ---------------------------------------------------------------------------
drop policy if exists "letter_pages_insert_own" on public.letter_pages;
create policy "letter_pages_insert_own"
  on public.letter_pages for insert
  to authenticated
  with check (
    exists (
      select 1 from public.letters l
      where l.id = letter_pages.letter_id and l.sender_id = auth.uid()
    )
    and not public.is_letter_sealed(letter_id::text)
    and public.is_own_letter_image_path(original_image_path, letter_id)
    and public.is_own_letter_image_path(processed_image_path, letter_id)
  );

drop policy if exists "letter_pages_update_own" on public.letter_pages;
create policy "letter_pages_update_own"
  on public.letter_pages for update
  to authenticated
  using (
    exists (
      select 1 from public.letters l
      where l.id = letter_pages.letter_id and l.sender_id = auth.uid()
    )
    and not public.is_letter_sealed(letter_id::text)
  )
  with check (
    exists (
      select 1 from public.letters l
      where l.id = letter_pages.letter_id and l.sender_id = auth.uid()
    )
    and not public.is_letter_sealed(letter_id::text)
    and public.is_own_letter_image_path(original_image_path, letter_id)
    and public.is_own_letter_image_path(processed_image_path, letter_id)
  );

drop policy if exists "letter_pages_delete_own" on public.letter_pages;
create policy "letter_pages_delete_own"
  on public.letter_pages for delete
  to authenticated
  using (
    exists (
      select 1 from public.letters l
      where l.id = letter_pages.letter_id and l.sender_id = auth.uid()
    )
    and not public.is_letter_sealed(letter_id::text)
  );

-- ---------------------------------------------------------------------------
-- envelopes
-- ---------------------------------------------------------------------------
drop policy if exists "envelopes_insert_own" on public.envelopes;
create policy "envelopes_insert_own"
  on public.envelopes for insert
  to authenticated
  with check (
    exists (
      select 1 from public.letters l
      where l.id = envelopes.letter_id and l.sender_id = auth.uid()
    )
    and not public.is_letter_sealed(letter_id::text)
  );

drop policy if exists "envelopes_update_own" on public.envelopes;
create policy "envelopes_update_own"
  on public.envelopes for update
  to authenticated
  using (
    exists (
      select 1 from public.letters l
      where l.id = envelopes.letter_id and l.sender_id = auth.uid()
    )
    and not public.is_letter_sealed(letter_id::text)
  )
  with check (
    exists (
      select 1 from public.letters l
      where l.id = envelopes.letter_id and l.sender_id = auth.uid()
    )
    and not public.is_letter_sealed(letter_id::text)
  );

drop policy if exists "envelopes_delete_own" on public.envelopes;
create policy "envelopes_delete_own"
  on public.envelopes for delete
  to authenticated
  using (
    exists (
      select 1 from public.letters l
      where l.id = envelopes.letter_id and l.sender_id = auth.uid()
    )
    and not public.is_letter_sealed(letter_id::text)
  );

-- ---------------------------------------------------------------------------
-- Storage: a sealed letter's image files cannot be added to, replaced or removed
-- ---------------------------------------------------------------------------
drop policy if exists "storage_originals_insert_own" on storage.objects;
create policy "storage_originals_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'letter-originals'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not public.is_letter_sealed((storage.foldername(name))[2])
  );

drop policy if exists "storage_originals_update_own" on storage.objects;
create policy "storage_originals_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'letter-originals'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not public.is_letter_sealed((storage.foldername(name))[2])
  )
  with check (
    bucket_id = 'letter-originals'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not public.is_letter_sealed((storage.foldername(name))[2])
  );

drop policy if exists "storage_originals_delete_own" on storage.objects;
create policy "storage_originals_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'letter-originals'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not public.is_letter_sealed((storage.foldername(name))[2])
  );

drop policy if exists "storage_pages_insert_own" on storage.objects;
create policy "storage_pages_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'letter-pages'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not public.is_letter_sealed((storage.foldername(name))[2])
  );

drop policy if exists "storage_pages_update_own" on storage.objects;
create policy "storage_pages_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'letter-pages'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not public.is_letter_sealed((storage.foldername(name))[2])
  )
  with check (
    bucket_id = 'letter-pages'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not public.is_letter_sealed((storage.foldername(name))[2])
  );

drop policy if exists "storage_pages_delete_own" on storage.objects;
create policy "storage_pages_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'letter-pages'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not public.is_letter_sealed((storage.foldername(name))[2])
  );
