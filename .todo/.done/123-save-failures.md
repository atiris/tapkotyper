# 123 The game runs without storage and says when progress is not kept

Depends on: 116-two-tabs.md

What and why: with site data blocked, reading `globalThis.localStorage` in the `Store` constructor's default value throws and the app never starts (reproduced in Chrome and Edge); a full storage makes `save()` return false and nobody looks. The browser is asked to keep data only for the teacher and the translator (`src/share/teacher.ts:256`), not for players. Spec changed: `.specify/profiles/profiles.md`.

Decisions
- `localStorage` and `sessionStorage` are reached through one safe getter; without them the store lives in memory for the visit. Check the other direct uses in `src` too (`grep -n "localStorage\|sessionStorage"`).
- Once per visit, after the first failed save or at the start without storage, a toast: "Tento prehliadač neukladá postup. Po zatvorení stránky sa stratí." In the player's settings, by export, the same line stays while it is true. Never during a level: it waits for the next screen.
- `navigator.storage.persist()` is asked once, when a player is created or imported (not for the guest), result ignored, no text about it.

### Step 1 - Safe storage, one message, persistence
- [x] `src/storage/store.ts`, `src/app/app.ts` (`saveProfile`), one shared persist helper used by the teacher and the translator too
- [x] Unit tests with a throwing and a full fake storage; e2e with an init script that makes the `localStorage` getter throw: a guest plays a level

## Finish
`npm run test:affected`.

## Done - 2026-12-28
Shipped: the game starts and plays without storage, one note per visit (toast, never over a level, hidden when one opens) and the same line in Settings > Data while true, `persist()` asked on create and import through the shared `askPersist` (teacher and own languages use it too).

Decisions:
- The safe getter lives in `store.ts` only. The other direct uses (keyboard gate, graphics, install, translator, teacher, `index.html`, the first-fetch script) already sit in `try`, so they were left.
- The text is `common.unsaved`: the `common` section is in the start texts, so a first visit shows it at once.
- A later save that succeeds (space freed) removes the settings line.
- `test:affected`: the whole e2e suite ran, 117 passed. The one failure was the new spec clicking a pulsing map node, fixed with reduced motion and rerun green.

Left out: nothing.
