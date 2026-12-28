# 122 A file that does not load leaves no dead end

What and why: reproduced with aborted requests: a missing mode chunk leaves an empty level page where Esc does nothing (`src/screens/level.ts:102`, no failure path), a missing language file keeps the start on "TapkoTyper" (`boot()` in `src/main.ts`), a failed word list is cached as empty for the visit and the child types only nonsense (`loadWords` in `src/words/words.ts`). It happens on a first visit over a bad line, or when another tab installed an update and the old cache is gone (`scripts/sw-template.js:64`). Spec changed: `.specify/experience/offline.md`.

Decisions
- Each of the three loads tries twice, 1 s apart. A failed result is never cached.
- Then a calm panel in the game's look: "Nepodarilo sa načítať hru. Skontroluj internet a skús to znova." with **Skúsiť znova** (reloads the page) and, inside the game, **Mapa svetov**. Esc goes to the map. Nothing saved is lost.
- At start, when no texts are there, the same panel comes from a small Slovak and English text in code, both shown.
- A level whose word list failed shows the panel instead of starting. When the service worker changed under the tab, "Skúsiť znova" brings the new version: no other handling.

### Step 1 - Retry and the panel
- [x] One helper for "twice, then throw"; the panel as one small UI module; texts in all languages
- [x] e2e: route aborts for a mode chunk, a language file and a word list; each shows the panel; after the route is allowed again the button brings the game

## Finish
`npm run test:affected`; the panel once in the browser, light and dark.

## Progress
- 2026-12-28 Step 1 and Finish done: test:affected (all, 117 e2e specs) green, panel checked in the browser, light and dark.
- Decisions: `twice` throws `LoadFailed` (src/engine/twice.ts). Screens and levels show the panel themselves, every other LoadFailed reaches it through an `unhandledrejection` handler in main.ts. A word list that fails does not block picking a player: the level asks again and shows the panel. A lazy screen chunk that fails shows the panel too (it reloaded in a loop before). Outside a level the X leads to the start; on the map and at start it only closes.

## Done - 2026-12-28
Shipped: the three loads try twice, then a calm panel with Try again and World map. Nothing left out.
