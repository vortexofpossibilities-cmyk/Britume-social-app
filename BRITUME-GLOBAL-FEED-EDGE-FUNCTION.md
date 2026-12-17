# BRITUME Global Feed — Supabase provider connection

This folder contains a Supabase Edge Function that fetches content only from the official YouTube Data API v3, Pixabay API and GNews API, then stores normalized records in `public.external_feed_items`. The app reads the cached records from the function. Opening or scrolling the app does **not** call the provider APIs.

## 1. Deploy the function

From the project root, with the Supabase CLI installed and linked to your BRITUME project:

```bash
supabase functions deploy global-feed
```

The function uses the Supabase server environment variables `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Keep the service-role key on the server only; never add it to the Expo app.

## 2. Add provider keys as Edge Function secrets

In Supabase Dashboard → Project Settings → Edge Functions → Secrets (or the Edge Functions secrets page), add these secrets:

- `YOUTUBE_API_KEY` — your restricted YouTube Data API v3 key
- `PIXABAY_API_KEY` — your Pixabay API key
- `GNEWS_API_KEY` — your GNews API key
- `BRITUME_SYNC_SECRET` — create a long, random secret used only to authorize feed refreshes

Do not put these values in `.env`, `app.json`, GitHub, source code, or any `EXPO_PUBLIC_` variable. Do not send the keys to ChatGPT or anyone else. If a key was ever committed publicly, rotate it.

## 3. Point the app at the Edge Function

In the Expo project root, create or edit `.env` and set:

```env
EXPO_PUBLIC_BRITUME_GLOBAL_FEED_URL=https://YOUR_PROJECT_REF.supabase.co/functions/v1/global-feed
```

Replace `YOUR_PROJECT_REF` with the project reference from the Supabase project URL. Restart Expo after changing `.env`.

## 4. Refresh provider content (controlled server-side action)

Send a POST request to the function URL with header `x-sync-secret` set to your `BRITUME_SYNC_SECRET`, and JSON body containing a country and one to three categories. Example body:

```json
{"country":"BW","categories":["sports","technology","business"]}
```

The sync is deliberately bounded to at most three categories per run to help protect provider quotas. Schedule refreshes conservatively; do not refresh on every app open or every user's scroll.

Supported category IDs: `sports`, `comedy`, `outdoors`, `cooking`, `technology`, `business`, `music`, `education`, `gaming`, `travel`, `science`, `fashion`, `entertainment`, `health`.

## 5. Review and publish

Fetched rows are inserted as **unpublished** (`is_published = false`) so an administrator can review titles, descriptions, thumbnails, source URLs and age suitability before they appear publicly. After review in Supabase Table Editor, set `is_published` to true only for suitable records. The app's public feed endpoint returns published rows only.

The function sets Pixabay's `safesearch=true` and YouTube's `safeSearch=moderate`, but these are not a replacement for BRITUME's own moderation. GNews articles also require review. Add reporting, blocking, moderation and takedown workflows before opening the feed to the public, especially if minors may use BRITUME.

## 6. Important provider and quota notes

- YouTube Data API v3 uses a daily quota measured in units; `search.list` is relatively expensive. The function requests at most 10 results per category refresh. Check the Google Cloud Console quota page for your project's actual remaining quota and current quota costs.
- Pixabay and GNews have plan-specific request limits and terms. Check each account dashboard and current API terms before choosing refresh frequency or using content commercially. GNews free access has non-commercial restrictions; do not use its free plan for commercial BRITUME activity.
- Country targeting is provider-dependent. YouTube supports a region hint; GNews supports a country parameter for supported markets; Pixabay search is not country-targeted. The app still filters cached records by the country metadata recorded during ingestion.
- External items retain source links and attribution. The function does not download/rehost third-party media. Video cards link/embed at the provider; they are not downloadable files.
- A successful deployment does not mean the APIs are connected until secrets are set, a sync is run, records are reviewed/published, and the app is pointed at the function URL.
