# BamBoo

A dating app for giant pandas: swipe profiles, match, chat. Red pandas sneak in as impostors — spot them and report them. One app, built twice for comparison.

| Folder     | What                                   | Status      |
| ---------- | -------------------------------------- | ----------- |
| `expo/`    | Expo + React Native + NativeWind       | In progress |
| `flutter/` | Flutter port of the same app           | In progress |
| `backend/` | Go API on Neon Postgres                | In progress |
| `database/` | Postgres schema and migrations        |             |
| `assets/`  | Images shared by both apps             |             |
| `docs/`    | [API contract](docs/api-contract.md) for the backend |   |

The app needs the backend running: there is no offline mode. `docs/api-contract.md` is the contract between them.

## Setup

Needs [Bun](https://bun.sh), Node 20+ and [Go](https://go.dev) 1.25+. Start the backend first: see [`backend/README.md`](backend/README.md).

```bash
bun install            # at the repo root: installs git hooks (commitlint + lint-staged)
cd expo && bun install
cp .env.example .env.local   # then fill in Auth0 and the backend URL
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
- Deploy the backend and the web app (EAS Hosting).
