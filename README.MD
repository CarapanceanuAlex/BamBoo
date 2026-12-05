# BamBoo

A dating app for giant pandas: swipe profiles, match, chat. Red pandas sneak in as impostors — spot them and report them. One app, built twice for comparison.

| Folder     | What                                   | Status      |
| ---------- | -------------------------------------- | ----------- |
| `expo/`    | Expo + React Native + NativeWind       | In progress |
| `flutter/` | Flutter port of the same app           | Planned     |
| `assets/`  | Images shared by both apps             |             |
| `docs/`    | [API contract](docs/api-contract.md) for the backend |   |

The backend (Neon Postgres) is built separately. Until it exists the app runs on a mock in `expo/src/api/`; `docs/api-contract.md` is what the backend must provide.

## Setup

Needs [Bun](https://bun.sh) and Node 20+.

```bash
bun install            # at the repo root: installs git hooks (commitlint + lint-staged)
cd expo && bun install
cp .env.example .env.local   # then fill in Auth0 and the AI chat key
bun start              # press w for web
```

Phones need a development build (Expo Go doesn't support Auth0's native SDK). See [`expo/README.md`](expo/README.md).

## Commits

[Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `chore:` …). A commit-msg hook checks the format.

## To do

- Test on a phone (development build):
  - Swipe-back from Chat and Profile (iOS).
  - Backdrop seam on pushed screens (Android).
  - Keyboard gap.
  - Landing logo (light and dark).
  - Login, onboarding, photos (library and camera) and location.
- Backend: build the endpoints in `docs/api-contract.md`, then switch `expo/src/api/` over. Until then all data resets on reload.
- Deploy (EAS Hosting for web and the API routes).
