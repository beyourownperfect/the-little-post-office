-- The Little Post Office — Initial Schema (Phase 1 & Phase 2 Foundation)
-- Security invariants:
--   1. RLS enabled on EVERY table with ZERO anon policies.
--   2. Storage buckets are strictly private (public = false).
--   3. Raw delivery tokens are NEVER stored in the DB (hash + AES-GCM ciphertext only).
--   4. No IP addresses, user agents, or analytics stored on letter events.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Helper: updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(left(new.raw_user_meta_data ->> 'display_name', 80), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- letters
-- ---------------------------------------------------------------------------
create table public.letters (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipient_name text not null default '' check (char_length(recipient_name) <= 80),
  recipient_email text check (recipient_email is null or char_length(recipient_email) <= 254),
  title text check (title is null or char_length(title) <= 120),
  message_note text check (message_note is null or char_length(message_note) <= 500),
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'opened', 'read', 'revoked')),
  allow_download boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  sent_at timestamptz,
  opened_at timestamptz,
  revoked_at timestamptz,
  scheduled_delivery_at timestamptz
);

create index letters_sender_updated_idx on public.letters (sender_id, updated_at desc);

create trigger letters_updated_at
  before update on public.letters
  for each row execute function public.handle_updated_at();

alter table public.letters enable row level security;

create policy "letters_select_own"
  on public.letters for select
  to authenticated
  using (sender_id = auth.uid());

create policy "letters_insert_own"
  on public.letters for insert
  to authenticated
  with check (sender_id = auth.uid());

create policy "letters_update_own"
  on public.letters for update
  to authenticated
  using (sender_id = auth.uid())
  with check (sender_id = auth.uid());

create policy "letters_delete_own"
  on public.letters for delete
  to authenticated
  using (sender_id = auth.uid());

-- ---------------------------------------------------------------------------
-- letter_pages
-- ---------------------------------------------------------------------------
create table public.letter_pages (
  id uuid primary key default gen_random_uuid(),
  letter_id uuid not null references public.letters (id) on delete cascade,
  original_image_path text not null,
  processed_image_path text not null,
  page_order integer not null check (page_order >= 0),
  processing_config jsonb not null default '{}'::jsonb,
  image_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (letter_id, page_order)
);

create index letter_pages_letter_order_idx on public.letter_pages (letter_id, page_order);

create trigger letter_pages_updated_at
  before update on public.letter_pages
  for each row execute function public.handle_updated_at();

alter table public.letter_pages enable row level security;

create policy "letter_pages_select_own"
  on public.letter_pages for select
  to authenticated
  using (exists (
    select 1 from public.letters l
    where l.id = letter_pages.letter_id and l.sender_id = auth.uid()
  ));

create policy "letter_pages_insert_own"
  on public.letter_pages for insert
  to authenticated
  with check (exists (
    select 1 from public.letters l
    where l.id = letter_pages.letter_id and l.sender_id = auth.uid()
  ));

create policy "letter_pages_update_own"
  on public.letter_pages for update
  to authenticated
  using (exists (
    select 1 from public.letters l
    where l.id = letter_pages.letter_id and l.sender_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.letters l
    where l.id = letter_pages.letter_id and l.sender_id = auth.uid()
  ));

create policy "letter_pages_delete_own"
  on public.letter_pages for delete
  to authenticated
  using (exists (
    select 1 from public.letters l
    where l.id = letter_pages.letter_id and l.sender_id = auth.uid()
  ));

-- ---------------------------------------------------------------------------
-- envelopes
-- ---------------------------------------------------------------------------
create table public.envelopes (
  id uuid primary key default gen_random_uuid(),
  letter_id uuid not null unique references public.letters (id) on delete cascade,
  envelope_theme text not null default 'traditional_cream',
  stamp_theme text not null default 'countryside_robin',
  seal_theme text not null default 'terracotta_wax',
  sender_display_name text not null default '' check (char_length(sender_display_name) <= 80),
  recipient_display_name text not null default '' check (char_length(recipient_display_name) <= 80),
  display_date date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger envelopes_updated_at
  before update on public.envelopes
  for each row execute function public.handle_updated_at();

alter table public.envelopes enable row level security;

create policy "envelopes_select_own"
  on public.envelopes for select
  to authenticated
  using (exists (
    select 1 from public.letters l
    where l.id = envelopes.letter_id and l.sender_id = auth.uid()
  ));

create policy "envelopes_insert_own"
  on public.envelopes for insert
  to authenticated
  with check (exists (
    select 1 from public.letters l
    where l.id = envelopes.letter_id and l.sender_id = auth.uid()
  ));

create policy "envelopes_update_own"
  on public.envelopes for update
  to authenticated
  using (exists (
    select 1 from public.letters l
    where l.id = envelopes.letter_id and l.sender_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.letters l
    where l.id = envelopes.letter_id and l.sender_id = auth.uid()
  ));

create policy "envelopes_delete_own"
  on public.envelopes for delete
  to authenticated
  using (exists (
    select 1 from public.letters l
    where l.id = envelopes.letter_id and l.sender_id = auth.uid()
  ));

-- ---------------------------------------------------------------------------
-- delivery_links (hash for lookup + AES-GCM ciphertext for sender re-copy)
-- ---------------------------------------------------------------------------
create table public.delivery_links (
  id uuid primary key default gen_random_uuid(),
  letter_id uuid not null references public.letters (id) on delete cascade,
  secure_token_hash text not null unique check (secure_token_hash ~ '^[0-9a-f]{64}$'),
  encrypted_token text,
  encrypted_token_iv text,
  expires_at timestamptz,
  revoked_at timestamptz,
  last_accessed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create unique index delivery_links_one_active_per_letter_idx
  on public.delivery_links (letter_id)
  where revoked_at is null;

alter table public.delivery_links enable row level security;

create policy "delivery_links_select_own"
  on public.delivery_links for select
  to authenticated
  using (exists (
    select 1 from public.letters l
    where l.id = delivery_links.letter_id and l.sender_id = auth.uid()
  ));

create policy "delivery_links_update_own"
  on public.delivery_links for update
  to authenticated
  using (exists (
    select 1 from public.letters l
    where l.id = delivery_links.letter_id and l.sender_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.letters l
    where l.id = delivery_links.letter_id and l.sender_id = auth.uid()
  ));

-- Note: INSERT into delivery_links is performed via Edge Function (service_role)
-- so encryption of the re-copy token uses a server-side secret exclusively.

-- ---------------------------------------------------------------------------
-- letter_events (minimal timestamps only — no IPs / user agents / analytics)
-- ---------------------------------------------------------------------------
create table public.letter_events (
  id uuid primary key default gen_random_uuid(),
  letter_id uuid not null references public.letters (id) on delete cascade,
  event_type text not null
    check (event_type in ('created', 'sent', 'link_issued', 'opened', 'read', 'revoked')),
  created_at timestamptz not null default timezone('utc', now())
);

create index letter_events_letter_created_idx on public.letter_events (letter_id, created_at desc);

alter table public.letter_events enable row level security;

create policy "letter_events_select_own"
  on public.letter_events for select
  to authenticated
  using (exists (
    select 1 from public.letters l
    where l.id = letter_events.letter_id and l.sender_id = auth.uid()
  ));

create policy "letter_events_insert_sender_events"
  on public.letter_events for insert
  to authenticated
  with check (
    event_type in ('created', 'sent', 'link_issued', 'revoked')
    and exists (
      select 1 from public.letters l
      where l.id = letter_events.letter_id and l.sender_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Atomic RPC: reorder_letter_pages
-- ---------------------------------------------------------------------------
create or replace function public.reorder_letter_pages(
  p_letter_id uuid,
  p_ordered_page_ids uuid[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_expected_count integer;
  v_provided_count integer;
  v_distinct_count integer;
  v_idx integer;
  v_page_id uuid;
begin
  if not exists (
    select 1 from public.letters
    where id = p_letter_id and sender_id = auth.uid()
  ) then
    raise exception 'Letter not found or access denied';
  end if;

  select count(*) into v_expected_count
  from public.letter_pages
  where letter_id = p_letter_id;

  v_provided_count := coalesce(array_length(p_ordered_page_ids, 1), 0);

  select count(distinct id) into v_distinct_count
  from unnest(p_ordered_page_ids) as id;

  if v_expected_count <> v_provided_count or v_distinct_count <> v_provided_count then
    raise exception 'Ordered page list must include every page of the letter exactly once';
  end if;

  -- Shift to temporary high offsets to avoid unique (letter_id, page_order) collisions
  update public.letter_pages
  set page_order = page_order + 100000
  where letter_id = p_letter_id;

  for v_idx in 1..v_provided_count loop
    v_page_id := p_ordered_page_ids[v_idx];
    update public.letter_pages
    set page_order = v_idx - 1
    where id = v_page_id and letter_id = p_letter_id;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Private Storage Buckets & Owner-Only Policies
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('letter-originals', 'letter-originals', false, 15728640, array['image/jpeg', 'image/png', 'image/webp']),
  ('letter-pages', 'letter-pages', false, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "storage_originals_select_own"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'letter-originals' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "storage_originals_insert_own"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'letter-originals' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "storage_originals_update_own"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'letter-originals' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'letter-originals' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "storage_originals_delete_own"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'letter-originals' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "storage_pages_select_own"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'letter-pages' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "storage_pages_insert_own"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'letter-pages' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "storage_pages_update_own"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'letter-pages' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'letter-pages' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "storage_pages_delete_own"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'letter-pages' and (storage.foldername(name))[1] = auth.uid()::text);
