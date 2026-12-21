# BamBoo — Expo app

Expo + React Native app with Expo Router (file-based routing), NativeWind (Tailwind classes) and Auth0 login.

## Tech stack

| Area                   | What we use                                                                                                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework              | [Expo](https://expo.dev) SDK 57, React Native 0.86, React 19.2, TypeScript (strict)                                                                                                           |
| Web                    | react-native-web (same code runs in the browser)                                                                                                                                              |
| Routing                | Expo Router (file-based, typed routes, `Stack.Protected` guards) and its server API route for GIFs (`src/app/api/gifs+api.ts`)                                                                |
| Styling                | NativeWind 4 + Tailwind CSS 3: theme colors are CSS variables (`src/theme.tsx`), named text sizes scale with the Text size / UI size settings                                                 |
| Animation and gestures | Reanimated 4 + react-native-worklets, react-native-gesture-handler (patched in `patches/` for Firefox), expo-haptics                                                                          |
| Navigation shell       | react-native-screens, react-native-safe-area-context, expo-status-bar, expo-system-ui, expo-splash-screen                                                                                     |
| Login                  | [Auth0](https://auth0.com) via react-native-auth0 (Universal Login, password reset email; web keeps the session with refresh tokens)                                                          |
| AI chat replies        | [Paralon](https://paraloncloud.com), called by the Go backend (`POST /api/v1/matches/{id}/reply`)                                                                                             |
| Payments               | [Mollie](https://www.mollie.com) hosted checkout, **test mode only** (no real money): paid plans and coin packs, created and checked by the Go backend; native opens it with expo-web-browser |
| In-app currency        | Coins (bought in packs) buy bamboo, lanterns (boost) and flutes (see who liked you); bamboo buys extras; kept by the backend; catalogue in `src/shop.ts`, plans in `src/tiers.ts`             |
| Analytics              | [Umami](https://umami.is) Cloud page views (`src/analytics.ts`, web script in `src/app/+html.tsx`); no cookies, public website id                                                             |
| Photos                 | Unsplash (stored in `src/data/photos.json` and the bot seed, credited wherever shown); expo-image-picker for profile and chat photos; expo-image                                              |
| Device                 | expo-location (distance to other pandas), expo-device, expo-constants (app version), expo-linking, AsyncStorage (theme, sizes, onboarding flag)                                               |
| Icons and fonts        | @expo/vector-icons (MaterialCommunityIcons), custom panda emoji PNGs, expo-font; expo-symbols is installed but iOS-only and unused                                                            |
| Backend                | The Go API in [`../backend`](../backend) on Neon Postgres (`EXPO_PUBLIC_API_URL`); contract in [`docs/api-contract.md`](../docs/api-contract.md)                                              |
| Builds                 | expo-dev-client development builds, EAS (`bunx eas-cli build`), expo-build-properties                                                                                                         |
| Tooling                | Bun, ESLint 9 (eslint-config-expo), Prettier, Jest + jest-expo, expo-doctor; repo root: husky, commitlint (Conventional Commits), lint-staged                                                 |
| Design                 | [`docs/design-system.md`](../docs/design-system.md) (sumi ink and bamboo, light and dark)                                                                                                     |

## Setup

1. `bun install`
2. `cp .env.example .env.local` and fill in:
   - `EXPO_PUBLIC_AUTH0_DOMAIN`, `EXPO_PUBLIC_AUTH0_CLIENT_ID` — from your Auth0 **Native** application.
   - `EXPO_PUBLIC_AUTH0_DB_CONNECTION` — optional, the Auth0 database connection for password reset emails (default `Username-Password-Authentication`).
   - `EXPO_PUBLIC_AUTH0_AUDIENCE` — the backend's API identifier in Auth0, and `EXPO_PUBLIC_API_URL` — the backend's address (`http://localhost:8080` on this computer, `http://10.0.2.2:8080` from the Android emulator). The app needs both: there is no offline mode.
   - `KLIPY_API_KEY` — reaction GIFs in Bamboon comments (Klipy app key from the [Partner Panel](https://partner.klipy.com/), server-only, read by `src/app/api/gifs+api.ts`). Without it the GIF button is hidden.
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

| Command          | What                                   |
| ---------------- | -------------------------------------- |
| `bun start`      | Dev server                             |
| `bun run check`  | Lint + typecheck + tests + expo-doctor |
| `bun run test`   | Unit tests (jest-expo)                 |
| `bun run format` | Prettier                               |

Add packages with `bunx expo install <pkg>` so versions match the Expo SDK.

## Structure

- `src/app/` — screens; each file is a route (no tests here: they would become routes)
- `src/api/` — the calls to the Go backend; the only place that talks to it
- `src/state/` — session (Auth0), matches and chats, settings, subscription, wallet, status, onboarding
- `src/components/` — shared UI (cards, modals, bamboo decor, settings rows)
- `src/theme.tsx` — light/dark palette; also feeds the Tailwind colors
- `../assets/` — images, shared with the Flutter app
