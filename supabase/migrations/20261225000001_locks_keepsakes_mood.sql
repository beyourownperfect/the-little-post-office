-- Assemble with Care Redesign: Atmosphere moods, tucked keepsakes, P.S. slips,
-- server-verified tactile puzzle locks, and optional synced Keepsake Box.

alter table public.envelopes
  add column if not exists atmosphere text not null default 'winter_hearth'
    check (atmosphere in ('winter_hearth', 'rainy_midnight', 'golden_sunday', 'monsoon_evening')),
  add column if not exists keepsake text not null default 'dried_orange'
    check (keepsake in ('none', 'pine_sprig', 'dried_orange', 'pressed_marigold', 'pressed_rose', 'lavender_sprig', 'ps_slip')),
  add column if not exists ps_note text check (ps_note is null or char_length(ps_note) <= 240);

alter table public.delivery_links
  add column if not exists lock_type text not null default 'none'
    check (lock_type in ('none', 'dial_code', 'word_cipher', 'seal_jigsaw')),
  add column if not exists lock_hint text check (lock_hint is null or char_length(lock_hint) <= 140),
  add column if not exists lock_secret_hash text,
  add column if not exists lock_secret_salt text,
  add column if not exists failed_unlock_attempts integer not null default 0,
  add column if not exists locked_until timestamptz;

-- Optional cloud-synced Keepsake Box for recipients who choose to sign in
create table if not exists public.saved_keepsakes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  share_token text not null check (char_length(share_token) between 32 and 128),
  sender_display_name text not null default '' check (char_length(sender_display_name) <= 80),
  title text check (title is null or char_length(title) <= 120),
  envelope_theme text not null default 'par_avion_airmail',
  seal_theme text not null default 'oxblood_quill',
  keepsake text not null default 'dried_orange',
  display_date date,
  saved_at timestamptz not null default timezone('utc', now()),
  unique (user_id, share_token)
);

alter table public.saved_keepsakes enable row level security;

create policy "saved_keepsakes_select_own"
  on public.saved_keepsakes for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "saved_keepsakes_insert_own"
  on public.saved_keepsakes for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "saved_keepsakes_delete_own"
  on public.saved_keepsakes for delete
  to authenticated
  using (user_id = (select auth.uid()));
