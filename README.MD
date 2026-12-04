# BamBoo

A panda-themed dating app: swipe profiles, match, chat. One app, built twice for comparison.

| Folder     | What                                        | Status      |
| ---------- | ------------------------------------------- | ----------- |
| `expo/`    | Expo + React Native + NativeWind            | In progress |
| `flutter/` | Flutter port of the same app                | Planned     |
| `assets/`  | Images shared by both apps                  |             |

Backend and database are built separately.

## Setup

Needs [Bun](https://bun.sh) and Node 20+.

```bash
bun install            # at the repo root: installs git hooks (commitlint + lint-staged)
cd expo && bun install
bun start
```

See [`expo/README.md`](expo/README.md) for the Expo app.

## Commits

[Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `chore:` …). A commit-msg hook checks the format.

# To do:
TODO:
- Test on a phone:
  - Swipe-back from Chat and Profile (iOS).
  - Backdrop seam on pushed screens (Android).
  - Keyboard gap.
  - Landing logo.
- Composer input shows raw :inlove: tokens while typing.
- Matches and messages reset on app reload, message likes when leaving the chat; needs the mock DB or backend.
- Plan the DB mockup with your colleague.
- Decide on tests (jest-expo).
