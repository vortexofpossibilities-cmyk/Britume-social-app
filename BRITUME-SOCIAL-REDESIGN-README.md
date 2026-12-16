# BRITUME Social Redesign — December 2026

This update changes the product direction to a social and communication platform with a familiar Facebook-style light interface and blue accents.

## Included in this source update

- Familiar light theme by default (members can still choose dark mode in settings).
- Existing profiles, friend requests, direct messages and group chats retained.
- Existing feed retained, with publishing restricted by a Supabase permission check and database policy.
- New BRITUME Rooms screen: create public rooms, discover/join rooms, send text messages, and receive room messages through Supabase Realtime.
- New Global Search screen: search the public internet for web pages, photos, videos and news through DuckDuckGo. Results open in the browser; they are not mirrored or hosted by BRITUME.
- Removed advertising shortcut and floating AI assistant from the primary app experience.

## Important: apply the Supabase migration

Before using Rooms or the controlled feed publisher permission, apply:

`supabase/migrations/202612160001_social_rooms_and_feed_permissions.sql`

Use the Supabase SQL Editor while signed in as the project owner. Do not expose service-role keys in the mobile app.

### Approving feed publishers

Only active rows in `public.feed_publishers` and BRITUME admins can publish to the public feed. To approve a member, the project owner can run:

```sql
insert into public.feed_publishers (user_id, granted_by, active)
values ('MEMBER_AUTH_USER_UUID', 'OWNER_AUTH_USER_UUID', true)
on conflict (user_id) do update set active = true, granted_by = excluded.granted_by, granted_at = now();
```

Replace both UUID placeholders with real Auth user IDs. Remove permission by setting `active = false` or deleting the row.

## Honest feature status

- Existing authentication, profile, friendship and direct/group chat features are retained from the uploaded project; they still require testing against the owner's Supabase project.
- Room creation, joining and text chat are implemented against the new Supabase tables and Realtime subscription. The migration must be applied first.
- Live room voice/video calling, screen sharing, participant moderation and call signalling are **not implemented in this ZIP**. They require a WebRTC client, signalling service, TURN/STUN configuration, permissions and device testing. The room screen states this rather than pretending calls are live.
- Global Search hands searches to a public search provider in the browser. It is not an in-app web crawler or an integrated search-results API.
- The feed permission is enforced by Supabase RLS, not just by hiding a button in the app.

## Setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and fill in the Supabase project URL and anon/publishable key.
3. Apply the SQL migration above.
4. Start with `npm start` (Android) or `npm run web` (web).
5. Test with two separate accounts: one approved feed publisher and one regular member; also test room messages from two accounts.

## Verification limitations

The source archive was updated, but dependency installation timed out in the build environment. A full TypeScript check, web export, Android build and live Supabase test could not be completed here. Treat this as an updated development ZIP, not a production-certified release.
