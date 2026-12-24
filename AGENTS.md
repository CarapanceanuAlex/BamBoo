# BamBoo

School project: a panda-themed dating app (swipe profiles, match, chat). Bamboo and sumi-ink visual style.

## Layout and roadmap

One app, built twice. **Current focus**: the Expo app and its Go backend.

- `expo/` — Expo + React Native + Expo Router + NativeWind, TypeScript strict.
- `flutter/` — Flutter port (Android and iOS, Riverpod, go_router). Same screens, same look, same names as Expo. Done: login, profile setup, Discover, panda profile, Matches, chat, report, Account and settings, Shop, paywall and payments, Bamboon and creator earnings, tab swiping, leaf gust, notification banners (in the app only). Not in Flutter: push notifications, embedded videos, the system share sheet.
- `assets/` — images shared by both apps. Add new images here, never inside an app folder, and list them in `assets/pubspec.yaml` (Flutter reads them as the package `bamboo_assets`).

The Go backend in `backend/` (Neon Postgres, schema in `database/`) holds all data; the app reaches it only through `expo/src/api/`. `docs/api-contract.md` is the contract between them: keep the three in step when an endpoint changes.

**Before touching anything in `expo/`, read `expo/AGENTS.md`** — Expo version rules, `expo install`, routing, EAS.

## Commands

- Repo root: `bun install` — installs git hooks (husky + commitlint + lint-staged). The pre-commit hook runs `eslint --fix` + `prettier --write` on staged JS/TS files in `expo/`, and `prettier --write` on staged JSON/MD/CSS.
- From `expo/`:
  - Install: `bun install`; add packages with `bunx expo install <pkg>`
  - Dev: `bun start` (web works directly). Phones need a development build, not Expo Go (`react-native-auth0` is native): `bunx expo run:android` / `bunx expo run:ios`, or `bunx eas-cli build --profile development`.
  - Full check: `bun run check` (lint + `tsc --noEmit` + jest + expo-doctor)
  - Format: `bun run format` (Prettier)
  - `expo/.env.local` (copy `.env.example`): Auth0 domain, client id and audience (login) and `EXPO_PUBLIC_API_URL` (the backend). Full list in `expo/README.md`. The Paralon (bot replies), Mollie (payments) and Klipy (GIF search) keys live in `backend/.env.local`.
  - Tests: `bun run test` (jest-expo, also part of `check`). Unit tests sit next to the code as `*.test.ts`, never in `src/app/` (every file there is a route). One file: `bun run test -- src/leafGust.test.ts`; by name: `bun run test -- -t "<name>"`.
  - Single checks: `bun run lint`, `bunx tsc --noEmit`.
- From `backend/` (Go; if `go` is not found, add `/usr/local/go/bin` to `PATH`):
  - Dev: `go run ./cmd/server` (port 8080). Run it from `backend/`: it reads `.env.local` from the current directory. Setup: `backend/README.md`.
  - Check: `gofmt -l . && go vet ./... && go test ./...`. The git hooks don't cover Go.
  - One test: `go test ./internal/httpapi -run TestShopPurchases`. Tests need no database, so SQL is not covered.
- From `flutter/`:
  - Dev: copy `.env.example` to `.env.local`, then `flutter run --dart-define-from-file=.env.local`.
  - Check: `dart format lib test && flutter analyze && flutter test`. One file: `flutter test test/session_test.dart`.
  - Icons: add each new one to `lib/theme/icons.dart`; importing `material_design_icons_flutter` directly does not compile on this Flutter version.

## Commits

Conventional Commits (`feat:`, `fix:`, `chore:` …), enforced by the commit-msg hook.

## Architecture (`backend/`)

- `cmd/server/main.go` wires the services; `internal/httpapi/server.go` lists every route. Handlers are `Server` methods, one file per feature, with SQL inline (pgx, no ORM).
- `AUTH0_DOMAIN`, `AUTH0_AUDIENCE` and `DATABASE_URL` are required. Mollie, Paralon, Klipy, photo storage and Auth0 Management are optional: without its keys, only that feature is off.
- `writeError` messages are shown to users: write them for people.
- Anything that spends or counts (wallet, likes, payments) runs in one transaction with the affected rows locked `FOR UPDATE`.
- Uploads stay in a private bucket: store the object key, sign the URL on read.
- Schema change: add the next numbered file in `database/migrations/` and update `latest_schema.sql`. Migrations are applied by hand, to a development Neon branch first.

## Architecture (`expo/src/`)

Feature-by-feature map: `docs/architecture.md`. Read the part for a feature before changing it, and update it in the same change.

Rules that span the app:

- Data: `api/index.ts` (and `api/payments.ts` for checkout) is the only backend access; every call takes the Auth0 token from `useSession().getApiAccessToken()`. It throws `ApiError`; show users only its message (`userMessage`). Screens read from the per-user stores in `state/` (`useSession`, `useMatches`, `useSettings`, `useSubscription`, `useWallet`, `usePayments`, `useMood`). `data/` only remembers the profiles the backend sent (`getPandaById`).
- Secrets stay server-side, in the Go backend: Paralon, Mollie and Klipy (GIF search, reached through `api/gifs.ts`).
- Sent messages and comments carry a `clientId`, reused on retry, so nothing is stored or charged twice.
- One source each: `tiers.ts` (plans, prices, perks, limits), `shop.ts` (packs, exchange, spend), `interests.ts`, `emojis.ts`, `gifts.ts`, `reports.ts`; colors in `theme.tsx`. The backend repeats some of these; change both sides: prices and packs (`payments.go`), shop costs (`wallet.go`), daily limits (`discover.go`), interests (`profile.go`), report reasons (`safety.go`), notification texts (`notifications.go`).
- Scenes reserve their own top: the shell has no top inset. Tabs pad with `useSceneTop()` or `useScrollUnderTop()`; pushed pages use `PushedScene`. Tab bottoms pad with `useBottomNavHeight()` + a margin, never a fixed number.
- Gestures: wrap any new sideways scroller in `NoTabSwipe`; every new Gesture Handler Pan reports its end with `useLeafGust()(dx, dy, vx, vy)` from `onEnd`.
- Every animation has a reduced-motion path (skip, fade or jump).
- Unsplash photos always keep their "Photo by <author> on Unsplash" credit.
- Blocked pandas are hidden everywhere (Discover, Bamboon, Matches, Profile).
- Pure logic and math live in top-level `src/*.ts` files with a `*.test.ts` next to them (`tabSwipe.ts`, `sheetGrowth.ts` …); components stay thin.
- Reuse `components/` (`Button`, `Card`, `EmptyState`, `ErrorState`, `LoadingState`, `AppModal` …) and `Decor.tsx` before writing new markup.

## Conventions

- Design system: `docs/design-system.md` — follow it for new UI and the Flutter port.
- Styling: NativeWind `className`. Theme colors are Tailwind classes (`bg-primary`, `text-ink`, `border-border`, `bg-card-overlay` …) that switch with light/dark automatically.
- `metro.config.js` sets `inlineRem: false`: rem stays a runtime value on native and `theme.tsx` sets it to 16 x UI size, so `p-6` = 24px at Medium (21px at Small, the default) and every rem class follows the UI size. Text uses the named sizes from `tailwind.config.js` (`text-title`, `text-body`, `text-caption` …, `leading-body`); never write `text-[Npx]` for text, it would not follow Text size. Raw numbers in `style` (icons, avatars, images) go through `useAppTheme().ui()`.
- `<Image>` sizes go on `style` (`style={{ width: 76, height: 76 }}`), not `className`: in Expo Go the class sizes were dropped and images rendered at full file size.
- Reanimated's `Animated.View` / `Animated.Text` ignore `className`: put their layout and colors in `style` (or wrap a plain `View`/`Text` that has the classes).
- Opacity modifiers (`bg-primary/40`) don't work on the theme colors because they are CSS variables; use `opacity-40` on the element.
- `theme.tsx` is the single source for colors (`gold` / `onGold` mark Premium); `tailwind.config.js` maps each to a CSS variable. A new color goes into `ThemeColors`, both palettes, and `tailwind.config.js`.
- Shadows: `boxShadow: shadowStyle(colors.shadow, { y, blur, opacity })` (helper in `theme.tsx`), never the deprecated `shadow*` props or `elevation`.
- Use `useAppTheme().colors` only where a raw value is required (shadow colors, icon `color` props, `StatusBar`).
- Navigate with `useRouter()` in `onPress`, not `Link asChild`: on web NativeWind turns `className` + `style` (or `active:` classes) into a style array, and `Link asChild` throws on it.
- `pointerEvents` goes in `style` (the prop is deprecated), and only as `"auto"` or `"none"` (or the `pointer-events-none` class): react-native-web passes inline values to CSS as-is, so `"box-none"`/`"box-only"` are silently ignored on web. For "box-only", wrap the children in a `pointerEvents: "none"` view.
- Icons: `@expo/vector-icons` `MaterialCommunityIcons`. `expo-symbols` is installed but iOS-only.
- Tab pages have no title row (the bottom nav names them); their content starts at `mt-3`. Pushed screens with a title (Profile) use a header row `mt-3 h-11 flex-row items-center` with `text-title font-extrabold text-ink`.
- `EmptyState` / `ErrorState` are borderless and take an `emoji` (a custom emoji name) shown above the title.
- Imports are relative (`../theme`).
- `expo/patches/` holds a `bun patch` for `react-native-gesture-handler@2.32.0` (Firefox mobile-mode swipe error). If an Expo upgrade changes that version, redo or drop the patch.
- Images load with `require("../../../assets/<file>.png")`. Metro watches `../assets` via `metro.config.js`.
