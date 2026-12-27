-- Enclosed vintage photographs ("Tucked Prints") separate from handwritten letter pages.

alter table public.letter_pages
  add column if not exists kind text not null default 'letter_page'
    check (kind in ('letter_page', 'photo')),
  add column if not exists caption text check (caption is null or char_length(caption) <= 140),
  add column if not exists photo_date text check (photo_date is null or char_length(photo_date) <= 32);
