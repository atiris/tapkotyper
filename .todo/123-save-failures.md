# 123 The game runs without storage and says when progress is not kept

Depends on: 116-two-tabs.md

What and why: with site data blocked, reading `globalThis.localStorage` in the `Store` constructor's default value throws and the app never starts (reproduced in Chrome and Edge); a full storage makes `save()` return false and nobody looks. The browser is asked to keep data only for the teacher and the translator (`src/share/teacher.ts:256`), not for players. Spec changed: `.specify/profiles/profiles.md`.

Decisions
- `localStorage` and `sessionStorage` are reached through one safe getter; without them the store lives in memory for the visit. Check the other direct uses in `src` too (`grep -n "localStorage\|sessionStorage"`).
- Once per visit, after the first failed save or at the start without storage, a toast: "Tento prehliadač neukladá postup. Po zatvorení stránky sa stratí." In the player's settings, by export, the same line stays while it is true. Never during a level: it waits for the next screen.
- `navigator.storage.persist()` is asked once, when a player is created or imported (not for the guest), result ignored, no text about it.

### Step 1 - Safe storage, one message, persistence
- [ ] `src/storage/store.ts`, `src/app/app.ts` (`saveProfile`), one shared persist helper used by the teacher and the translator too
- [ ] Unit tests with a throwing and a full fake storage; e2e with an init script that makes the `localStorage` getter throw: a guest plays a level

## Finish
`npm run test:affected`.
