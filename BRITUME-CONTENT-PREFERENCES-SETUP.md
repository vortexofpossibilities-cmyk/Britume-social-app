# BRITUME content preferences and country discovery

## Added in this update
- Device-region suggestion using `expo-localization` (locale region only; no GPS permission is requested).
- Manual country selection and an All countries option.
- Multi-select interests: sports, comedy, outdoors, cooking, technology, business, music, education, gaming, travel, science, fashion, entertainment and health/wellbeing.
- Preferences are saved locally on the device with AsyncStorage.
- Global Feed sends `country`, `categories` and optional `type` query parameters to the configured backend.
- Supabase external feed records can carry optional `country_code` and `category` metadata.

## Setup
1. Run `npm install` so Expo installs `expo-localization` for SDK 54.
2. Apply `supabase/migrations/202612170001_global_feed_preferences.sql` in the Supabase SQL editor.
3. Configure your trusted Global Feed backend to accept `country`, `categories` (comma-separated) and `type` query parameters. It should return only content allowed for those filters, and include `country_code` and `category` on each item where known.
4. Test on an Android device. The detected country comes from the device's locale/region setting, which may differ from physical location if the device region is set differently. Users can always override it manually.

## Important limits
- Country and interest preferences are local to the device in this first version; they are not yet synced across devices or stored in the user's Supabase profile.
- The country picker includes a broad ISO region-code list; the displayed country names use the device JavaScript internationalization data where available.
- Choosing a category does not create content. Actual results depend on the provider backend and available BRITUME posts.
- This update does not yet connect YouTube, Pixabay or GNews API keys. Keep provider keys in server-side secrets, never in `EXPO_PUBLIC_*` variables.
