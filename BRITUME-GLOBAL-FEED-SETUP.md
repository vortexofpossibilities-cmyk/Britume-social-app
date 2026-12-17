# BRITUME Global Feed — integration handoff

## What this update adds
- `app/global-feed.tsx`: Global feed screen with For You, Videos, Posts and News filters.
- `src/lib/globalFeed.ts`: normalized feed client. It reads from a server endpoint first, or from the Supabase `external_feed_items` read-only table.
- More menu entry: **BRITUME Global Feed**.
- `supabase/migrations/202612160002_external_global_feed.sql`: read-only public feed table and indexes.

## Connect your providers later
Set this public app environment variable to your own backend endpoint:

`EXPO_PUBLIC_BRITUME_GLOBAL_FEED_URL=https://YOUR-DOMAIN.example/api/britume/global-feed`

The endpoint must return JSON in this shape:

```json
{
  "items": [
    {
      "id": "provider-item-id",
      "title": "A title",
      "description": "Short description",
      "content_type": "video",
      "source_name": "Provider name",
      "source_url": "https://provider.example/watch/item",
      "media_url": "https://cdn.provider.example/permitted-video.mp4",
      "thumbnail_url": "https://cdn.provider.example/thumbnail.jpg",
      "published_at": "2026-12-16T10:00:00Z",
      "provider": "provider-id",
      "embed_url": "https://provider.example/embed/item"
    }
  ]
}
```

`content_type` must be `video`, `post` or `news`. Only HTTPS source/media/thumbnail/embed URLs are accepted. `media_url` should only be supplied for media that the provider permits you to stream directly. If a provider only permits embedding, omit `media_url` and provide an approved `embed_url`; the app links to the source instead of downloading or scraping it.

## Provider backend requirements
- Keep API secrets on the server/Edge Function; never put secret keys in `EXPO_PUBLIC_*` variables or the mobile app.
- Use official APIs, approved RSS feeds, licensed content or provider-authorized embeds. Do not scrape private/personalized feeds or bypass access controls.
- Preserve source attribution and link users to the original item.
- Respect API quotas, caching rules, geographic restrictions, age/safety requirements, takedown requests and provider terms.
- Deduplicate items, moderate content, and return a stable ID and publication date.
- Never use the Supabase service-role key in the app. The SQL migration intentionally gives public clients read-only access to published rows.

## Supabase alternative
If you do not configure the endpoint, the app reads published rows from `external_feed_items`. Apply the migration in the Supabase SQL editor. Populate the table only from a trusted backend using the service role on the server, never from the client app.

## Honest current limitations
- The screen and normalized API/database integration points are implemented; it will show real external items only after you connect a provider backend or populate the table.
- Provider-specific OAuth, API requests, quotas and legal/terms review are not included because no provider accounts or credentials have been connected.
- External platform embeds may need provider-specific native/web players. This version plays permitted direct HTTPS video files and links to other provider pages/embed URLs; it does not claim to support every platform's embedded player.
- The global screen combines external items with BRITUME public posts. The existing Home and Reels screens remain in place.
- Run `npm install`, `npm run typecheck`, `npm run build`, then test Android and web after configuring environment variables and Supabase.


## User country and interest filters
The app sends optional `country`, `categories` (comma-separated) and `type` query parameters to the configured endpoint. The backend should filter its cached provider results using these values. Include `country_code` and `category` in returned item records when known. A missing `country` means all countries; a missing `categories` means all topics. See `BRITUME-CONTENT-PREFERENCES-SETUP.md`.
