# BamBoo — Expo app

Expo + React Native app with Expo Router (file-based routing), NativeWind (Tailwind classes) and Auth0 login.

## Setup

1. `bun install`
2. `cp .env.example .env.local` and fill in:
   - `EXPO_PUBLIC_AUTH0_DOMAIN`, `EXPO_PUBLIC_AUTH0_CLIENT_ID` — from your Auth0 **Native** application.
   - `PARALON_API_KEY` — AI chat replies.
   - `MOLLIE_API_KEY` — Mollie key, server-only; paid-plan checkout. An organization access token (`access_…`) also needs `MOLLIE_PROFILE_ID` (`pfl_…`); payments are always created in test mode. Restart `bun start` after setting it.
   - `UNSPLASH_ACCESS_KEY` — only for `bun run photos`.
3. In the Auth0 application settings add:
   - **Allowed Callback URLs** and **Allowed Logout URLs**:
     `bamboo://<your-domain>/ios/com.bamboo.app/callback`,
     `bamboo://<your-domain>/android/com.bamboo.app/callback`,
     `http://localhost:8081`
   - **Allowed Web Origins**: `http://localhost:8081`
   - Leave **Application Login URI** empty (it only accepts public https addresses).
   - Turn on **Refresh Token Rotation** (web keeps the session across reloads with the refresh token).

## Run

- Web: `bun start`, then press `w`.
- Phones: a development build, not Expo Go (Auth0, camera and location use native code):
  - `bunx expo run:android` (Android Studio) or `bunx expo run:ios` (Xcode, macOS)
  - or in the cloud: `bunx eas-cli build --profile development`
  - Rebuild after adding a package with native code or changing `app.json` plugins.

## Scripts

| Command          | What                                            |
| ---------------- | ----------------------------------------------- |
| `bun start`      | Dev server                                      |
| `bun run check`  | Lint + typecheck + tests + expo-doctor          |
| `bun run test`   | Unit tests (jest-expo)                          |
| `bun run format` | Prettier                                        |
| `bun run photos` | Fetch Unsplash photos for pandas that have none |

Add packages with `bunx expo install <pkg>` so versions match the Expo SDK.

## Structure

- `src/app/` — screens; each file is a route (no tests here: they would become routes)
- `src/api/` — the mock backend; the only file that changes when the real API exists
- `src/state/` — session (Auth0), matches and chats, settings, status, onboarding
- `src/components/` — shared UI (cards, modals, bamboo decor, settings rows)
- `src/theme.tsx` — light/dark palette; also feeds the Tailwind colors
- `../assets/` — images, shared with the Flutter app
