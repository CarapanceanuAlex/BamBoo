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
- Fix the expo-router warning "You are passing an array of styles to a child of <Slot>". Landing is no longer the cause; I was finding which page logs it when we stopped.
- Fix the 42px dark band above Chat in dark mode. The dim overlay doesn't cover the spacer.
- Test on a phone:
  - Swipe-back from Chat and Profile (iOS).
  - Backdrop seam on pushed screens (Android).
  - Keyboard gap.
  - Landing logo.
- Update AGENTS.md: FocusedScene is now tabs only, there's a new PushedScene, and setDarkMode is gone.
- Run /code-review medium on today's last batch.
- Connect Discover and Mood to the mock data.
- Composer input shows raw :smiley: while typing.
- Sent messages and likes aren't saved; needs the mock DB or backend.
- Plan the DB mockup with your colleague.
- Decide on tests (jest-expo).
- Nothing is committed.
