-- The Quiet Desk: custom occasion tags, optional sender keepsake note,
-- writer-controlled one-shot recipient echo, and private Keepsake Box pencil notes.

alter table public.envelopes
  add column if not exists keepsake_note text check (keepsake_note is null or char_length(keepsake_note) <= 80),
  add column if not exists event_tag text check (event_tag is null or char_length(event_tag) <= 40),
  add column if not exists allow_echo boolean not null default true;

alter table public.letters
  add column if not exists recipient_echo text check (recipient_echo is null or char_length(recipient_echo) <= 160),
  add column if not exists recipient_echo_at timestamptz;

alter table public.saved_keepsakes
  add column if not exists event_tag text check (event_tag is null or char_length(event_tag) <= 40),
  add column if not exists keepsake_note text check (keepsake_note is null or char_length(keepsake_note) <= 80),
  add column if not exists personal_note text check (personal_note is null or char_length(personal_note) <= 200);

-- Allow owners to update their private pencil notes & custom occasion tags on saved keepsakes
drop policy if exists "saved_keepsakes_update_own" on public.saved_keepsakes;
create policy "saved_keepsakes_update_own"
  on public.saved_keepsakes for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
