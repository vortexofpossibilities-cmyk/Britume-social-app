-- Optional metadata used to filter cached external content by user preferences.
alter table public.external_feed_items
  add column if not exists country_code text,
  add column if not exists category text;

create index if not exists external_feed_items_country_category_date_idx
  on public.external_feed_items (country_code, category, published_at desc)
  where is_published = true;
