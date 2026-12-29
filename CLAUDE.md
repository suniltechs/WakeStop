# CLAUDE.md — WakeStop

Private, standalone project.

## Scope

**Private and self-contained.** This project stands alone: it shares no code,
history, conventions or context with any other repository on this machine, and
nothing outside this folder informs it.

- Do not read from, reference, or import anything outside `WakeStop/`.
- Do not write notes about this project into any other project's memory store.
- Do not carry patterns across from other work on this machine — decisions here
  are made for this product on its own terms.

Treat it as a different client with a different codebase.

**Start every session from this folder.** Claude Code keys its memory, notes and
scratch files to the directory it was launched from, so a session started
elsewhere records this project's work into that other project's memory.
Launching here gives WakeStop its own namespace and makes the rule above hold by
construction rather than by care.

## Working rules

- **No Claude Artifacts.** Design mockups, comparisons and previews are written
  as self-contained `.html` files inside this folder (`mockup/`) and opened
  locally. The user owns the files; nothing gets published.

## Project

WakeStop is a personal, local-only location alarm (Expo + React Native). The
user picks a stop; the app tracks GPS in the background and rings when the
device enters the chosen radius. No account, server, analytics or route history.

- Entry: `index.ts` → `App.tsx`
- `src/components/` — screens and UI
- `src/services/` — tracking, notifications, storage, shortcuts, widget
- `src/utils/` — pure logic (distance, trip status, commute, coordinates)
- `src/widget/` — Android home-screen widget
- `tests/` — Node test runner over `.test.mjs` files

## Commands

- `npm test` — run unit tests
- `npm run typecheck` — TypeScript check
- `npm run check` — typecheck + Expo dependency check
- `npm run android` — build and run the dev client on Android

Background location does not work in Expo Go; use the development client.
