# BamBoo — Expo app

Expo + React Native app with Expo Router (file-based routing), NativeWind (Tailwind classes) and Auth0 login.

## Tech stack

| Area                   | What we use                                                                                                                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Framework              | [Expo](https://expo.dev) SDK 57, React Native 0.86, React 19.2, TypeScript (strict)                                                                                                                                            |
| Web                    | react-native-web (same code runs in the browser)                                                                                                                                                                               |
| Routing                | Expo Router (file-based, typed routes, `Stack.Protected` guards) and its server API routes (`src/app/api/*+api.ts`)                                                                                                            |
| Styling                | NativeWind 4 + Tailwind CSS 3: theme colors are CSS variables (`src/theme.tsx`), named text sizes scale with the Text size / UI size settings                                                                                  |
| Animation and gestures | Reanimated 4 + react-native-worklets, react-native-gesture-handler (patched in `patches/` for Firefox), expo-haptics                                                                                                           |
| Navigation shell       | react-native-screens, react-native-safe-area-context, expo-status-bar, expo-system-ui, expo-splash-screen                                                                                                                      |
| Login                  | [Auth0](https://auth0.com) via react-native-auth0 (Universal Login, password reset email; web keeps the session with refresh tokens)                                                                                           |
| AI chat replies        | [Paralon](https://paraloncloud.com) (OpenAI-style chat API, model in `PARALON_MODEL`), called only from the server route `src/app/api/chat+api.ts`                                                                             |
| Payments               | [Mollie](https://www.mollie.com) hosted checkout, **test mode only** (no real money): paid plans and coin packs, server routes `src/app/api/payments+api.ts` and `payments/[id]+api.ts`; native opens it with expo-web-browser |
| In-app currency        | Coins (bought in packs) buy bamboo, lanterns (boost) and flutes (see who liked you); bamboo buys extras; all in the mock api; catalogue in `src/shop.ts`, plans in `src/tiers.ts`                                              |
| Analytics              | [Umami](https://umami.is) Cloud page views (`src/analytics.ts`, web script in `src/app/+html.tsx`); no cookies, public website id                                                                                              |
| Photos                 | Unsplash (fetched once by `bun run photos` into `src/data/photos.json`, credited wherever shown); expo-image-picker for profile and chat photos; expo-image                                                                    |
| Device                 | expo-location (distance to other pandas), expo-device, expo-constants (app version), expo-linking, AsyncStorage (theme, sizes, onboarding flag)                                                                                |
| Icons and fonts        | @expo/vector-icons (MaterialCommunityIcons), custom panda emoji PNGs, expo-font; expo-symbols is installed but iOS-only and unused                                                                                             |
| Backend                | Mock in `src/api/index.ts` (in memory, resets on reload) until the Neon Postgres backend exists; contract in [`docs/api-contract.md`](../docs/api-contract.md)                                                                 |
| Builds                 | expo-dev-client development builds, EAS (`bunx eas-cli build`), expo-build-properties                                                                                                                                          |
| Tooling                | Bun, ESLint 9 (eslint-config-expo), Prettier, Jest + jest-expo, expo-doctor; repo root: husky, commitlint (Conventional Commits), lint-staged                                                                                  |
| Design                 | [`docs/design-system.md`](../docs/design-system.md) (sumi ink and bamboo, light and dark)                                                                                                                                      |

## Setup

1. `bun install`
2. `cp .env.example .env.local` and fill in:
   - `EXPO_PUBLIC_AUTH0_DOMAIN`, `EXPO_PUBLIC_AUTH0_CLIENT_ID` — from your Auth0 **Native** application.
   - `EXPO_PUBLIC_AUTH0_DB_CONNECTION` — optional, the Auth0 database connection for password reset emails (default `Username-Password-Authentication`).
   - `PARALON_API_KEY` — AI chat replies (`PARALON_API_URL`, `PARALON_MODEL` have defaults). `PARALON_VISION=1` sends chat photos to the model as images, only if it supports image input.
   - `MOLLIE_API_KEY` — Mollie key, server-only; checkout for plans and coin packs. An organization access token (`access_…`) also needs `MOLLIE_PROFILE_ID` (`pfl_…`); payments are always created in test mode. `PAYMENT_RETURN_ORIGINS` lists extra web origins Mollie may send people back to (localhost:8081 is always allowed). Restart `bun start` after setting them.
   - `KLIPY_API_KEY` — reaction GIFs in Bamboon comments (Klipy app key from the [Partner Panel](https://partner.klipy.com/), server-only, read by `src/app/api/gifs+api.ts`). Without it the GIF button is hidden.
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
- Phones: a development build, not Expo Go (Auth0, camera, location and notifications use native code; rebuild after adding a native package):
  - `bunx expo run:android` (Android Studio) or `bunx expo run:ios` (Xcode, macOS)
  - or in the cloud: `bunx eas-cli build --profile development`
  - Rebuild after adding a package with native code or changing `app.json` plugins.

## Test payments

Plans and coin packs go through Mollie in test mode; no real money moves. On Mollie's checkout pay by card with:

- Card number: `2223 0000 1047 9399`
- Expiry: any future date; CVC: any 3 digits; name: anything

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
- `src/state/` — session (Auth0), matches and chats, settings, subscription, wallet, status, onboarding
- `src/components/` — shared UI (cards, modals, bamboo decor, settings rows)
- `src/theme.tsx` — light/dark palette; also feeds the Tailwind colors
- `../assets/` — images, shared with the Flutter app
