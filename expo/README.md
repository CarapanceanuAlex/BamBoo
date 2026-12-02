# BamBoo — Expo app

Expo + React Native app with Expo Router (file-based routing) and NativeWind (Tailwind classes).

## Run

```bash
bun install
bun start          # then press a (Android), i (iOS) or w (web)
```

## Scripts

| Command          | What                           |
| ---------------- | ------------------------------ |
| `bun start`      | Dev server                     |
| `bun run check`  | Lint + typecheck + expo-doctor |
| `bun run format` | Prettier                       |

Add packages with `bunx expo install <pkg>` so versions match the Expo SDK.

## Structure

- `src/app/` — screens; each file is a route
- `src/components/` — shared UI (bottom nav, bamboo decor)
- `src/theme.tsx` — light/dark palette; also feeds the Tailwind colors
- `../assets/` — images, shared with the Flutter app
