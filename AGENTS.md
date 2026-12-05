# BamBoo

School project: a panda-themed dating app (swipe profiles, match, chat). Bamboo and sumi-ink visual style.

## Layout and roadmap

One app, built twice:

- `expo/` — Expo + React Native + Expo Router + NativeWind, TypeScript strict. **Current focus**: finish the frontend here.
- `flutter/` — Flutter port, started after the Expo frontend is done. Same screens, same look. Empty for now (only a placeholder `Flutter.txt`).
- `assets/` — images shared by both apps. Add new images here, never inside an app folder.

A colleague builds the backend and database. Data in the frontend is local/mock until then.

**Before touching anything in `expo/`, read `expo/AGENTS.md`** — Expo version rules, `expo install`, routing, EAS.

## Commands (bun)

- Repo root: `bun install` — installs git hooks (husky + commitlint + lint-staged). The pre-commit hook runs `eslint --fix` + `prettier --write` on staged JS/TS files in `expo/`, and `prettier --write` on staged JSON/MD/CSS.
- From `expo/`:
  - Install: `bun install`; add packages with `bunx expo install <pkg>`
  - Dev: `bun start`
  - Full check: `bun run check` (lint + `tsc --noEmit` + expo-doctor)
  - Format: `bun run format` (Prettier)
  - Chat replies need `expo/.env.local` (copy `.env.example`, add the key).
  - Photos: `bun run photos` — fetches Unsplash photos into `src/data/photos.json` only for pandas that have none (key `UNSPLASH_ACCESS_KEY` in `expo/.env.local`); the app never calls the API.
  - No tests exist yet.

## Commits

Conventional Commits (`feat:`, `fix:`, `chore:` …), enforced by the commit-msg hook.

## App structure (`expo/src/`)

- `app/_layout.tsx` — root `Stack` inside the app shell (backdrop, side safe areas, 448px max width).
- Tab scenes are transparent so the backdrop shows through. `Tabs` wraps them in `components/FocusedScene.tsx` (`screenLayout`), which hides unfocused tabs; without it, old tabs show through the current one. The navigation theme's background is transparent for the same reason.
- Every scene starts at the screen top and reserves the status bar itself (`useSceneTop()` in `components/PushedScene.tsx`); the shell has no top inset. The top strip, chat dim and canopy then belong to the scene and slide with it on iOS swipe-back. `index` and `(tabs)` use the transparent `RootScene` in `_layout.tsx`; every other stack screen uses `PushedScene`: opaque, with its own backdrop, so the screen underneath stays visible during swipe-back.
- `app/index.tsx` — landing; "get swiping" replaces into the tabs.
- `app/(tabs)/` — `discover` (swipe deck: `SwipeDeck`/`SwipeCard`/`PandaCard`; right = like, left = pass, up = super-like, tap = profile; one-step undo; filters in `filters.ts` + `FilterModal`, in memory; `MatchModal` on a match), `matches`, `mood` (pandas by mood), `account` under Expo Router `Tabs`; `components/BottomNav.tsx` is the `tabBar`. Tab screens pad their bottom with `useBottomNavHeight()` + a margin, never a fixed number.
- `app/chat/[id].tsx`, `app/profile.tsx` (`?id=<pandaId>&from=discover|chat`) — pushed on the stack, no bottom nav. Back = `router.back()`, falling back to `router.replace` for deep links. From Discover, the profile shows Pass/Like/Super-like and hands the choice back through `state/swipeRequest.tsx` (`useSwipeRequest()`); from a chat, report/block returns to Matches with `router.dismissTo`.
- Report/block: `ChatOptionsModal` (chat options and the profile's ⋯ menu) opens `ReportModal` / `BlockModal` from `ReportBlockModals.tsx`.
- `components/` — shared UI (`Button`, `Card`, `EmptyState`, `ErrorState`, `LoadingState`, `AppModal`, `PandaAvatar`, `Chip`, `PhotoCredit` from `PandaCard`) and `Decor.tsx` (`SumiBackdrop`, `BambooCanopy`, `BambooFrame`, `InkSeal` …). Reuse these before writing new markup.
- `types/` — data models (`Panda.species` is `giant` or `red`; red pandas show a "Red panda" tag and talk as red pandas in chat); `data/` — mock data and lookups (`getPandaById`, `getMessagesForMatch`) until the colleague's backend exists.
- `state/matches.tsx` — in-memory store for matches and messages (`useMatches()`: `matches`, `seenPandaIds`, `blockedPandaIds`, `reports`, `getMatch`, `addMatch` (with `{ superLike }`), `removeMatch`, `undoMatch`, `blockPanda`, `reportPanda`, `getMessages`, `sendMessage`, `typingMatchIds`, `replyFailed`, `retryReply`), seeded from mock data, reset on reload. Read matches and messages from here, not from `data/`. Panda replies come from the server route `src/app/api/chat+api.ts` (Paralon, key in `expo/.env.local`, see `.env.example`), called through `api/chat.ts` (`fetchPandaReply`) so the key never reaches the client. Unmatched and blocked pandas stay in `seenPandaIds`, so Discover never shows them again; `undoMatch` drops a match without that, so undo can bring the card back. Blocked pandas are hidden everywhere (Discover, Mood, Matches, Profile); reports are stored in memory only.
- Panda photos are hotlinked Unsplash images (`Panda.photos`, from `data/photos.json`); anywhere they show, the "Photo by <author> on Unsplash" credit must stay with them.
- `state/status.tsx` — the user's Notes-style status in memory (`useMyStatus()`: `myStatus`, `setMyStatus`), edited on Account; pandas carry theirs in `Panda.status`. `components/NotesRow.tsx` (top of Matches) shows both; `time.ts` has `timeAgo`.
- `emojis.ts` — custom emoji registry. Messages store emojis as `:name:` tokens; `splitEmojiTokens` turns them into inline images. New emoji = PNG in `assets/emojis/` + one line in `customEmojis`.
- `analytics.ts` — Umami page-view tracking, wired up in `app/_layout.tsx` and `app/+html.tsx`. The website id in it is public on purpose.
- `storage/preferences.ts` — preferences saved with AsyncStorage; `theme.tsx` loads them and holds the splash until then.
- `theme.tsx` — `ThemeProvider` + `useAppTheme()` returning `{ isDark, colors, cssVars, themeMode, setThemeMode }`. `themeMode` is `system | light | dark`, picked on Account. `cssVars` re-applies the palette inside portals (web `Modal`).

## Conventions

- Styling: NativeWind `className`. Theme colors are Tailwind classes (`bg-primary`, `text-ink`, `border-border`, `bg-card-overlay` …) that switch with light/dark automatically.
- `metro.config.js` sets `inlineRem: 16` (NativeWind defaults to 14), so Tailwind sizes match web Tailwind: `p-6` = 24px. Use arbitrary values (`text-[29px]`) for anything off the scale.
- `<Image>` sizes go on `style` (`style={{ width: 76, height: 76 }}`), not `className`: in Expo Go the class sizes were dropped and images rendered at full file size.
- Opacity modifiers (`bg-primary/40`) don't work on the theme colors because they are CSS variables; use `opacity-40` on the element.
- `theme.tsx` is the single source for colors; `tailwind.config.js` maps each to a CSS variable. A new color goes into `ThemeColors`, both palettes, and `tailwind.config.js`.
- Shadows: `boxShadow: shadowStyle(colors.shadow, { y, blur, opacity })` (helper in `theme.tsx`), never the deprecated `shadow*` props or `elevation`.
- Use `useAppTheme().colors` only where a raw value is required (shadow colors, icon `color` props, `StatusBar`).
- Navigate with `useRouter()` in `onPress`, not `Link asChild`: on web NativeWind turns `className` + `style` (or `active:` classes) into a style array, and `Link asChild` throws on it.
- Icons: `@expo/vector-icons` `MaterialCommunityIcons`. `expo-symbols` is installed but iOS-only.
- Tab pages have no title row (the bottom nav names them); their content starts at `mt-3`. Pushed screens with a title (Profile) use a header row `mt-3 h-11 flex-row items-center` with `text-[29px] font-extrabold text-ink`.
- `EmptyState` / `ErrorState` are borderless and take an `emoji` (a custom emoji name) shown above the title.
- Imports are relative (`../theme`).
- `expo/patches/` holds a `bun patch` for `react-native-gesture-handler@2.32.0` (Firefox mobile-mode swipe error). If an Expo upgrade changes that version, redo or drop the patch.
- Images load with `require("../../../assets/<file>.png")`. Metro watches `../assets` via `metro.config.js`.
