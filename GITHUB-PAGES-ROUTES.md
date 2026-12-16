# BRITUME GitHub Pages route fix

The Rooms and Global Search screens are Expo Router routes:

- `app/rooms.tsx` → `/rooms`
- `app/global-search.tsx` → `/global-search`

The deployed site was using a `/Britume-social-app` base path even though the site is hosted at the account root (`https://vortexofpossibilities-cmyk.github.io`). The incorrect base path can cause route resolution problems, so it has been removed.

GitHub Pages also needs a fallback for direct route URLs. The web build now copies `dist/index.html` to `dist/404.html` after Expo export. This allows GitHub Pages to hand deep links back to Expo Router.

## Build and deploy

```bash
npm install
npm run build
```

Publish the contents of `dist/` to the GitHub Pages deployment source. Do not publish the repository root instead of the `dist` output.

After deployment, test the site home page, then navigate to Rooms and Global Search. Also test refreshing each route.

Note: Rooms currently include room creation/joining and text chat when Supabase is configured and the migration is applied. Voice/video calling still needs a calling provider/WebRTC implementation. Global Search opens external search-provider results; it does not yet display those results inside BRITUME.
