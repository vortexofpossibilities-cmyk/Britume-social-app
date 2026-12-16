-- BRITUME Global Feed: normalized, provider-approved external content cache.
-- Populate this table from a trusted server/Edge Function after checking each provider's terms.
create table if not exists public.external_feed_items (
  id text primary key,
  title text not null,
  description text,
  content_type text not null check (content_type in ('video','post','news')),
  source_name text not null,
  source_url text not null,
  media_url text,
  thumbnail_url text,
  published_at timestamptz,
  provider text not null,
  embed_url text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  constraint external_feed_source_https check (source_url ~ '^https://'),
  constraint external_feed_media_https check (media_url is null or media_url ~ '^https://'),
  constraint external_feed_thumbnail_https check (thumbnail_url is null or thumbnail_url ~ '^https://'),
  constraint external_feed_embed_https check (embed_url is null or embed_url ~ '^https://')
);
create index if not exists external_feed_items_published_date_idx
  on public.external_feed_items (is_published, published_at desc);
create index if not exists external_feed_items_type_date_idx
  on public.external_feed_items (content_type, published_at desc)
  where is_published = true;
alter table public.external_feed_items enable row level security;
drop policy if exists "Anyone can read published external feed items" on public.external_feed_items;
create policy "Anyone can read published external feed items"
  on public.external_feed_items for select
  using (is_published = true);
-- No client insert/update/delete policy is created. Only a trusted backend/service role
-- should ingest, moderate and publish provider content.
