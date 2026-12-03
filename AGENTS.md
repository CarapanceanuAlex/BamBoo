# BamBoo

School project: a panda-themed dating app (swipe profiles, match, chat). Bamboo and sumi-ink visual style.

## Layout and roadmap

One app, built twice:

- `expo/` — Expo + React Native + Expo Router + NativeWind, TypeScript strict. **Current focus**: finish the frontend here.
- `flutter/` — Flutter port, started after the Expo frontend is done. Same screens, same look.
- `assets/` — images shared by both apps. Add new images here, never inside an app folder.

A colleague builds the backend and database. Data in the frontend is local/mock until then.

**Before touching anything in `expo/`, read `expo/AGENTS.md`** — Expo version rules, `expo install`, routing, EAS.

## Commands (bun)

- Repo root: `bun install` — installs git hooks (husky + commitlint + lint-staged).
- From `expo/`:
  - Install: `bun install`; add packages with `bunx expo install <pkg>`
  - Dev: `bun start`
  - Full check: `bun run check` (lint + `tsc --noEmit` + expo-doctor)
  - No tests exist yet.

## Commits

Conventional Commits (`feat:`, `fix:`, `chore:` …), enforced by the commit-msg hook.

## App structure (`expo/src/`)

- `app/_layout.tsx` — root `Stack` inside the app shell (backdrop, canopy, safe area, 448px max width).
- Tab scenes are transparent so the backdrop shows through. `Tabs` wraps them in `components/FocusedScene.tsx` (`screenLayout`), which hides unfocused tabs; without it, old tabs show through the current one. The navigation theme's background is transparent for the same reason.
- Pushed stack screens (everything except `index` and `(tabs)`) are wrapped in `components/PushedScene.tsx`: opaque, with its own backdrop offset by `insets.top + shellTopSpacer` to line up with the shell's. That keeps the screen underneath visible during iOS swipe-back.
- `app/index.tsx` — landing; "get swiping" replaces into the tabs.
- `app/(tabs)/` — `discover` (swipe deck: `SwipeDeck`/`SwipeCard`/`PandaCard`, right = match), `matches`, `mood` (pandas by mood), `account` under Expo Router `Tabs`; `components/BottomNav.tsx` is the `tabBar`. Tab screens pad their bottom with `useBottomNavHeight()` + a margin, never a fixed number.
- `app/chat/[id].tsx`, `app/profile.tsx` (`?id=<pandaId>`) — pushed on the stack, no bottom nav. Back = `router.back()`, falling back to `router.replace` for deep links.
- `components/` — shared UI (`Button`, `Card`, `EmptyState`, `ErrorState`, `LoadingState`, `AppModal`) and `Decor.tsx` (`SumiBackdrop`, `BambooCanopy`, `BambooFrame`, `InkSeal` …). Reuse these before writing new markup.
- `types/` — data models; `data/` — mock data and lookups (`getPandaById`, `getMessagesForMatch`) until the colleague's backend exists.
- `state/matches.tsx` — in-memory matches store (`useMatches()`: `matches`, `getMatch`, `addMatch`, `removeMatch`), seeded from `initialMatches`, reset on reload. Read matches from here, not from `data/`.
- `emojis.ts` — custom emoji registry. Messages store emojis as `:name:` tokens; `splitEmojiTokens` turns them into inline images. New emoji = PNG in `assets/emojis/` + one line in `customEmojis`.
- `storage/preferences.ts` — preferences saved with AsyncStorage; `theme.tsx` loads them and holds the splash until then.
- `theme.tsx` — `ThemeProvider` + `useAppTheme()` returning `{ isDark, colors, cssVars, themeMode, setThemeMode }`. `themeMode` is `system | light | dark`, picked on Account. `cssVars` re-applies the palette inside portals (web `Modal`).

## Conventions

- Styling: NativeWind `className`. Theme colors are Tailwind classes (`bg-primary`, `text-ink`, `border-border`, `bg-card-overlay` …) that switch with light/dark automatically.
- `metro.config.js` sets `inlineRem: 16` (NativeWind defaults to 14), so Tailwind sizes match web Tailwind: `p-6` = 24px. Use arbitrary values (`text-[29px]`) for anything off the scale.
- `<Image>` sizes go on `style` (`style={{ width: 76, height: 76 }}`), not `className`: in Expo Go the class sizes were dropped and images rendered at full file size.
- Opacity modifiers (`bg-primary/40`) don't work on the theme colors because they are CSS variables; use `opacity-40` on the element.
- `theme.tsx` is the single source for colors; `tailwind.config.js` maps each to a CSS variable. A new color goes into `ThemeColors`, both palettes, and `tailwind.config.js`.
- Use `useAppTheme().colors` only where a raw value is required (shadow colors, icon `color` props, `StatusBar`).
- Navigate with `useRouter()` in `onPress`, not `Link asChild`: on web NativeWind turns `className` + `style` (or `active:` classes) into a style array, and `Link asChild` throws on it.
- Icons: `@expo/vector-icons` `MaterialCommunityIcons`. `expo-symbols` is installed but iOS-only.
- Screen titles sit in a header row `mt-3 h-11 flex-row items-center` with `text-[29px] font-extrabold text-ink`, and no top padding on the screen container, so every title lands at the same height. Subtitles go below that row, never inside it.
- Imports are relative (`../theme`).
- Images load with `require("../../../assets/<file>.png")`. Metro watches `../assets` via `metro.config.js`.
