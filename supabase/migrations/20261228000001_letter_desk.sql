-- The letter desk: how a letter was packed by hand (paper, keepsakes and where they lie, where the
-- stamp was put), and two puzzles. Only adds things, so older letters and links keep working.

alter table public.envelopes
  add column if not exists desk jsonb
    check (desk is null or (jsonb_typeof(desk) = 'object' and pg_column_size(desk) <= 4096));

alter table public.delivery_links drop constraint if exists delivery_links_lock_type_check;
alter table public.delivery_links
  add constraint delivery_links_lock_type_check
    check (lock_type in ('none', 'dial_code', 'word_cipher', 'seal_jigsaw', 'letter_box', 'music_box'));
